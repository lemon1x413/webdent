import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { hashPassword, verifyPassword } from './password';
import { SessionPayload } from './session';

@Injectable()
export class AuthService {
  // Checked when the email is unknown, so the response time does not reveal which emails exist.
  private readonly dummyHash = hashPassword('dummy-password');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  /** Returns a signed session token and the public part of the user. */
  async login(dto: LoginDto) {
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email.toLowerCase(), deletedAt: null },
    });
    const valid = await verifyPassword(user?.passwordHash ?? (await this.dummyHash), dto.password);
    if (!user || !valid) throw new UnauthorizedException('Invalid email or password');

    const payload: SessionPayload = {
      sub: user.id,
      clinicId: user.clinicId,
      role: user.role,
      tv: user.tokenVersion,
    };
    return { token: await this.jwt.signAsync(payload), user: publicUser(user) };
  }

  async me(userId: string) {
    return publicUser(await this.prisma.user.findUniqueOrThrow({ where: { id: userId } }));
  }

  async register(dto: RegisterDto) {
    const passwordHash = await hashPassword(dto.password);
    try {
      // A nested create runs in one transaction: no clinic without an owner.
      const clinic = await this.prisma.clinic.create({
        data: {
          name: dto.clinicName.trim(),
          users: {
            create: {
              role: 'OWNER',
              email: dto.email.toLowerCase(),
              passwordHash,
              fullName: dto.fullName.trim(),
            },
          },
        },
        include: { users: { select: { id: true } } },
      });
      return { clinicId: clinic.id, userId: clinic.users[0].id };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Email is already registered');
      }
      throw e;
    }
  }
}

function publicUser(user: User) {
  return { id: user.id, clinicId: user.clinicId, role: user.role, fullName: user.fullName };
}

import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { hashPassword } from './password';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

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

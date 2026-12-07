import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '../generated/prisma/client';
import { requiredEnv } from '../env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RequestPasswordResetDto, ResetPasswordDto } from './dto/password-reset.dto';
import { RegisterDto } from './dto/register.dto';
import { hashToken, newToken } from './one-time-token';
import { hashPassword, verifyPassword } from './password';
import { SessionPayload } from './session';

const RESET_TTL_MS = 60 * 60 * 1000;
const RESET_EMAILS_PER_HOUR = 3;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly webUrl = requiredEnv('WEB_URL');
  // Checked when the email is unknown, so the response time does not reveal which emails exist.
  private readonly dummyHash = hashPassword('dummy-password');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
  ) {}

  /** Returns a signed session token and the public part of the user. */
  async login(dto: LoginDto) {
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email.toLowerCase(), deletedAt: null },
      include: { clinic: { select: { status: true } } },
    });
    const valid = await verifyPassword(user?.passwordHash ?? (await this.dummyHash), dto.password);
    if (!user || !valid) throw new UnauthorizedException('Invalid email or password');
    // Told only after the password check, so it does not reveal anything to strangers.
    if (user.clinic.status !== 'ACTIVE') {
      throw new ForbiddenException('The clinic is scheduled for deletion');
    }

    return { token: await this.sign(user), user: publicUser(user) };
  }

  /** Signs out every other session of the user and returns a new token for this one. */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await verifyPassword(user.passwordHash, dto.currentPassword))) {
      throw new ForbiddenException('Current password is incorrect');
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await hashPassword(dto.newPassword),
        tokenVersion: { increment: 1 },
      },
    });
    return this.sign(updated);
  }

  /**
   * Always answers the same and equally fast, so the response does not reveal whether the email
   * is registered: everything after the lookup runs after the response is sent.
   */
  async requestPasswordReset(dto: RequestPasswordResetDto) {
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email.toLowerCase(), deletedAt: null },
    });
    if (!user) return;
    void this.sendResetLink(user).catch((e: unknown) =>
      this.logger.error(`Password reset email to user ${user.id} failed`, e),
    );
  }

  private async sendResetLink(user: User) {
    const live = {
      userId: user.id,
      purpose: 'RESET_PASSWORD' as const,
      expiresAt: { gt: new Date() },
    };
    // Tokens live one hour, so the live ones are those created in the last hour.
    // Limits emails to someone else's inbox; parallel requests may pass one or two extra.
    if ((await this.prisma.oneTimeToken.count({ where: live })) >= RESET_EMAILS_PER_HOUR) return;

    const { token, tokenHash } = newToken();
    await this.prisma.$transaction([
      // Only the newest link works.
      this.prisma.oneTimeToken.updateMany({
        where: { ...live, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.oneTimeToken.create({
        data: {
          userId: user.id,
          purpose: 'RESET_PASSWORD',
          tokenHash,
          expiresAt: new Date(Date.now() + RESET_TTL_MS),
        },
      }),
    ]);
    const link = `${this.webUrl}/reset-password?token=${token}`;
    await this.mail.send(
      user.email,
      'Відновлення пароля WebDent',
      `Щоб встановити новий пароль, перейдіть за посиланням (діє 1 годину):\n${link}\n\n` +
        'Якщо ви не просили відновити пароль, просто проігноруйте цей лист.',
    );
  }

  /** Sets the new password and signs out every session of the user. */
  async resetPassword(dto: ResetPasswordDto) {
    const passwordHash = await hashPassword(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      const token = await tx.oneTimeToken.findUnique({
        where: { tokenHash: hashToken(dto.token) },
      });
      // The conditional update makes the link single-use even for two parallel requests.
      const used =
        token?.purpose === 'RESET_PASSWORD' &&
        (await tx.oneTimeToken.updateMany({
          where: { id: token.id, usedAt: null, expiresAt: { gt: new Date() } },
          data: { usedAt: new Date() },
        }));
      if (!token || !used || used.count !== 1) {
        throw new BadRequestException('The link is invalid or has expired');
      }
      await tx.user.update({
        where: { id: token.userId, deletedAt: null },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      });
    });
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

  private sign(user: User) {
    const payload: SessionPayload = {
      sub: user.id,
      clinicId: user.clinicId,
      role: user.role,
      tv: user.tokenVersion,
    };
    return this.jwt.signAsync(payload);
  }
}

function publicUser(user: User) {
  return { id: user.id, clinicId: user.clinicId, role: user.role, fullName: user.fullName };
}

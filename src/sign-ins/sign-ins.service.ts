import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import type {
  IssueCodeDto,
  LoginDto,
  ResetPasswordDto,
  SignInAccountRecord,
  SignInChallengeRecord,
  SignInProfile,
  SignInPurpose,
  VerifyCodeDto,
} from './dto/sign-in.dto';

const CODE_TTL_MS = 15 * 60 * 1000;

function hashSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

function validatePasswordPolicy(password: string): void {
  const charLength = [...password].length;
  const byteLength = Buffer.byteLength(password, 'utf8');
  if (charLength < 8 || !password.trim() || byteLength > 72) {
    throw new BadRequestException(
      'Use at least 8 characters and at most 72 bytes.',
    );
  }
}

@Injectable()
export class SignInsService {
  private readonly accounts = new Map<string, SignInAccountRecord>();
  private readonly challenges = new Map<string, SignInChallengeRecord>();

  constructor() {
    this.seedDemoAccounts();
  }

  private accountKey(tenantId: string, email: string): string {
    return `${tenantId.trim().toLowerCase() || 'default'}:${email.trim().toLowerCase()}`;
  }

  private challengeKey(
    tenantId: string,
    email: string,
    purpose: SignInPurpose,
  ): string {
    return `${this.accountKey(tenantId, email)}:${purpose}`;
  }

  private seedDemoAccounts(): void {
    const now = new Date().toISOString();
    const seeds: Array<{
      tenantId: string;
      email: string;
      profile: SignInProfile;
      password: string;
      active: boolean;
    }> = [
      {
        tenantId: 'default',
        email: 'ana@example.test',
        profile: 'central',
        password: 'demo-password-123',
        active: true,
      },
      {
        tenantId: 'default',
        email: 'lucas@example.test',
        profile: 'operator',
        password: 'demo-password-123',
        active: true,
      },
      {
        tenantId: 'default',
        email: 'julia@example.test',
        profile: 'operator',
        password: '',
        active: true,
      },
    ];

    for (const seed of seeds) {
      const key = this.accountKey(seed.tenantId, seed.email);
      this.accounts.set(key, {
        tenantId: seed.tenantId,
        email: seed.email,
        profile: seed.profile,
        active: seed.active,
        passwordHash: seed.password ? hashSecret(seed.password) : '',
        updatedAt: now,
      });
    }
  }

  login(dto: LoginDto): {
    status: 'ok';
    tenantId: string;
    email: string;
    profile: SignInProfile;
    token: string;
  } {
    const tenantId = dto.tenantId?.trim() || 'default';
    const email = dto.email.trim().toLowerCase();
    const account = this.accounts.get(this.accountKey(tenantId, email));

    if (!account || !account.active || !account.passwordHash) {
      throw new UnauthorizedException(
        'Invalid credentials or inactive account',
      );
    }

    if (account.passwordHash !== hashSecret(dto.password)) {
      throw new UnauthorizedException(
        'Invalid credentials or inactive account',
      );
    }

    return {
      status: 'ok',
      tenantId: account.tenantId,
      email: account.email,
      profile: account.profile,
      token: `sess_${randomUUID()}`,
    };
  }

  issueCode(dto: IssueCodeDto): {
    challengeId: string;
    expiresAt: string;
    code: string;
  } {
    const tenantId = dto.tenantId?.trim() || 'default';
    const email = dto.email.trim().toLowerCase();
    const key = this.challengeKey(tenantId, email, dto.purpose);

    const existingAccount = this.accounts.get(this.accountKey(tenantId, email));
    if (!existingAccount) {
      this.accounts.set(this.accountKey(tenantId, email), {
        tenantId,
        email,
        profile: dto.profile ?? 'operator',
        active: true,
        passwordHash: '',
        updatedAt: new Date().toISOString(),
      });
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();
    const challenge: SignInChallengeRecord = {
      challengeId: `chg_${randomUUID()}`,
      tenantId,
      email,
      purpose: dto.purpose,
      code,
      expiresAt,
    };

    // Overwrites any previous code so only the latest code remains valid
    this.challenges.set(key, challenge);

    return {
      challengeId: challenge.challengeId,
      expiresAt,
      code,
    };
  }

  private assertValidChallenge(
    tenantId: string,
    email: string,
    purpose: SignInPurpose,
    code: string,
  ): SignInChallengeRecord {
    const key = this.challengeKey(tenantId, email, purpose);
    const challenge = this.challenges.get(key);

    if (!challenge || challenge.consumedAt) {
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    if (Date.parse(challenge.expiresAt) <= Date.now()) {
      this.challenges.delete(key);
      throw new UnauthorizedException('Verification code has expired');
    }

    if (challenge.code !== code.trim()) {
      throw new UnauthorizedException('Invalid verification code');
    }

    return challenge;
  }

  verifyCode(dto: VerifyCodeDto): {
    status: 'verified';
    challengeId: string;
    expiresAt: string;
  } {
    const tenantId = dto.tenantId?.trim() || 'default';
    const email = dto.email.trim().toLowerCase();
    const challenge = this.assertValidChallenge(
      tenantId,
      email,
      dto.purpose,
      dto.code,
    );

    const key = this.challengeKey(tenantId, email, dto.purpose);
    const verified: SignInChallengeRecord = {
      ...challenge,
      verifiedAt: new Date().toISOString(),
    };
    this.challenges.set(key, verified);

    return {
      status: 'verified',
      challengeId: verified.challengeId,
      expiresAt: verified.expiresAt,
    };
  }

  resetPassword(dto: ResetPasswordDto): {
    status: 'ok';
    activated: boolean;
    tenantId: string;
    email: string;
    profile: SignInProfile;
    token: string;
  } {
    validatePasswordPolicy(dto.password);

    const tenantId = dto.tenantId?.trim() || 'default';
    const email = dto.email.trim().toLowerCase();
    const challenge = this.assertValidChallenge(
      tenantId,
      email,
      dto.purpose,
      dto.code,
    );

    const accKey = this.accountKey(tenantId, email);
    const currentAccount = this.accounts.get(accKey);
    const profile: SignInProfile = currentAccount?.profile ?? 'operator';
    const now = new Date().toISOString();

    this.accounts.set(accKey, {
      tenantId,
      email,
      profile,
      active: true,
      passwordHash: hashSecret(dto.password),
      updatedAt: now,
    });

    const chgKey = this.challengeKey(tenantId, email, dto.purpose);
    this.challenges.set(chgKey, {
      ...challenge,
      consumedAt: now,
    });

    return {
      status: 'ok',
      activated: dto.purpose === 'activation',
      tenantId,
      email,
      profile,
      token: `sess_${randomUUID()}`,
    };
  }
}

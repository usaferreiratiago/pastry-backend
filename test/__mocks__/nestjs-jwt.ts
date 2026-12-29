/* eslint-disable prettier/prettier */
import {
  DynamicModule,
  InjectionToken,
  Module,
  OptionalFactoryDependency,
} from '@nestjs/common';
import * as crypto from 'crypto';

export interface JwtSignOptions {
  secret?: string;
  expiresIn?: string | number;
  subject?: string;
  audience?: string | string[];
  issuer?: string;
  jwtid?: string;
}

export interface JwtVerifyOptions {
  secret?: string;
  algorithms?: string[];
  audience?: string | string[];
  issuer?: string;
  ignoreExpiration?: boolean;
}

export interface JwtModuleOptions {
  secret?: string;
  signOptions?: JwtSignOptions;
  verifyOptions?: JwtVerifyOptions;
}

export interface JwtModuleAsyncOptions {
  imports?: unknown[];
  useFactory?: (
    ...args: unknown[]
  ) => JwtModuleOptions | Promise<JwtModuleOptions>;
  inject?: Array<InjectionToken | OptionalFactoryDependency>;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
  return Buffer.from(padded, 'base64').toString('utf8');
}

function parseExpiresInSeconds(expiresIn: string | number | undefined): number {
  if (typeof expiresIn === 'number' && Number.isFinite(expiresIn)) {
    return expiresIn;
  }
  if (typeof expiresIn === 'string') {
    const match = expiresIn.trim().match(/^(\d+)(s|m|h|d)?$/i);
    if (match) {
      const value = Number(match[1]);
      const unit = (match[2] ?? 's').toLowerCase();
      if (unit === 's') return value;
      if (unit === 'm') return value * 60;
      if (unit === 'h') return value * 3600;
      if (unit === 'd') return value * 86400;
    }
  }
  return 900;
}

export class JwtService {
  private readonly secret: string;
  private readonly defaultExpiresIn: number;

  constructor(options?: JwtModuleOptions) {
    this.secret =
      options?.secret ??
      options?.signOptions?.secret ??
      process.env.JWT_SECRET ??
      'test-secret';
    this.defaultExpiresIn = parseExpiresInSeconds(
      options?.signOptions?.expiresIn,
    );
  }

  sign(payload: Record<string, unknown>, options?: JwtSignOptions): string {
    const now = Math.floor(Date.now() / 1000);
    const expiresIn =
      options?.expiresIn !== undefined
        ? parseExpiresInSeconds(options.expiresIn)
        : this.defaultExpiresIn;

    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const claims: Record<string, unknown> = {
      ...payload,
      iat: now,
      exp: now + expiresIn,
    };
    if (options?.subject) claims.sub = options.subject;
    if (options?.audience) claims.aud = options.audience;
    if (options?.issuer) claims.iss = options.issuer;
    if (options?.jwtid) claims.jti = options.jwtid;

    const body = base64UrlEncode(JSON.stringify(claims));
    const signingInput = `${header}.${body}`;
    const secret = options?.secret ?? this.secret;
    const sig = base64UrlEncode(
      crypto.createHmac('sha256', secret).update(signingInput).digest(),
    );
    return `${signingInput}.${sig}`;
  }

  signAsync(
    payload: Record<string, unknown>,
    options?: JwtSignOptions,
  ): Promise<string> {
    return Promise.resolve(this.sign(payload, options));
  }

  verify<T extends Record<string, unknown> = Record<string, unknown>>(
    token: string,
    options?: JwtVerifyOptions,
  ): T {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid JWT format');
    }

    const [header, body, sig] = parts;
    const secret = options?.secret ?? this.secret;
    const expectedSig = base64UrlEncode(
      crypto
        .createHmac('sha256', secret)
        .update(`${header}.${body}`)
        .digest(),
    );

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (
      sigBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      throw new Error('Invalid JWT signature');
    }

    const decoded = JSON.parse(base64UrlDecode(body)) as T & {
      exp?: number;
    };
    if (
      !options?.ignoreExpiration &&
      typeof decoded.exp === 'number' &&
      decoded.exp < Math.floor(Date.now() / 1000)
    ) {
      throw new Error('JWT expired');
    }

    return decoded;
  }

  verifyAsync<T extends Record<string, unknown> = Record<string, unknown>>(
    token: string,
    options?: JwtVerifyOptions,
  ): Promise<T> {
    return Promise.resolve(this.verify<T>(token, options));
  }
}

@Module({})
export class JwtModule {
  static register(options?: JwtModuleOptions): DynamicModule {
    return {
      module: JwtModule,
      providers: [
        {
          provide: JwtService,
          useValue: new JwtService(options),
        },
      ],
      exports: [JwtService],
    };
  }

  static registerAsync(options: JwtModuleAsyncOptions): DynamicModule {
    return {
      module: JwtModule,
      providers: [
        {
          provide: JwtService,
          useFactory: async (...args: unknown[]) => {
            const cfg = options.useFactory
              ? await options.useFactory(...args)
              : {};
            return new JwtService(cfg);
          },
          inject: options.inject ?? [],
        },
      ],
      exports: [JwtService],
    };
  }
}

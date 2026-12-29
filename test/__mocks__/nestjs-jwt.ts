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
}

export interface JwtModuleOptions {
  secret?: string;
  signOptions?: { expiresIn?: string | number };
}

export interface JwtModuleAsyncOptions {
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

export class JwtService {
  private readonly secret: string;

  constructor(options?: { secret?: string }) {
    this.secret = options?.secret ?? process.env.JWT_SECRET ?? 'test-secret';
  }

  sign(payload: Record<string, unknown>, options?: JwtSignOptions): string {
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const body = base64UrlEncode(JSON.stringify(payload));
    const signingInput = `${header}.${body}`;
    const sig = base64UrlEncode(
      crypto
        .createHmac('sha256', options?.secret ?? this.secret)
        .update(signingInput)
        .digest(),
    );
    return `${signingInput}.${sig}`;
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
          useValue: new JwtService({ secret: options?.secret }),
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
            return new JwtService({ secret: cfg.secret });
          },
          inject: options.inject ?? [],
        },
      ],
      exports: [JwtService],
    };
  }
}

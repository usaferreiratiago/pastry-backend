/* eslint-disable @typescript-eslint/no-redundant-type-constituents */
/* eslint-disable prettier/prettier */
import { DynamicModule, Module, Type } from '@nestjs/common';

export interface PassportModuleOptions {
  defaultStrategy?: string | string[];
  property?: string;
  session?: boolean;
}

type VerifyCallback = (
  payload: unknown,
  done: (err: unknown, user?: unknown) => void,
) => void;

type StrategyConstructor = new (
  ...args: unknown[]
) => Record<string, unknown>;

@Module({})
export class PassportModule {
  static register(options?: PassportModuleOptions): DynamicModule {
    void options;
    return {
      module: PassportModule,
    };
  }
}

export function AuthGuard(type?: string | string[]): Type<unknown> {
  void type;
  class MockAuthGuard {
    canActivate(): boolean {
      return true;
    }
  }
  return MockAuthGuard;
}

export function PassportStrategy<T extends Type<unknown>>(
  Strategy: T,
  name?: string,
): Type<InstanceType<T>> {
  void name;
  const BaseStrategy = Strategy as unknown as StrategyConstructor;

  class MixinStrategy extends BaseStrategy {
    constructor(...args: unknown[]) {
      const hasVerifyCallback = typeof args[args.length - 1] === 'function';
      if (hasVerifyCallback) {
        super(...args);
        return;
      }

      const verify: VerifyCallback = (payload, done) => {
        const self = this as unknown as {
          validate?: (p: unknown) => unknown | Promise<unknown>;
        };
        if (typeof self.validate !== 'function') {
          done(null, payload);
          return;
        }
        Promise.resolve(self.validate(payload))
          .then((user) => done(null, user))
          .catch((err) => done(err, false));
      };

      super(...args, verify);
    }
  }

  return MixinStrategy as unknown as Type<InstanceType<T>>;
}

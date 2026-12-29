import { DynamicModule, Module, Type } from '@nestjs/common';

export interface PassportModuleOptions {
  defaultStrategy?: string | string[];
  property?: string;
  session?: boolean;
}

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
  class MockStrategy extends (Strategy as Type<Record<string, unknown>>) {
    constructor(...args: unknown[]) {
      super(...args);
    }
  }
  return MockStrategy as unknown as Type<InstanceType<T>>;
}

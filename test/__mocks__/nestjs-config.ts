import { DynamicModule, Module } from '@nestjs/common';

export interface ConfigModuleOptions {
  isGlobal?: boolean;
  envFilePath?: string | string[];
  load?: Array<() => Record<string, unknown>>;
  cache?: boolean;
}

export class ConfigService {
  get<T = string>(key: string, defaultValue?: T): T | undefined {
    const value = process.env[key];
    return (value as T | undefined) ?? defaultValue;
  }

  getOrThrow<T = string>(key: string): T {
    const value = process.env[key];
    if (value === undefined) {
      throw new Error(`Configuration key "${key}" does not exist`);
    }
    return value as T;
  }
}

@Module({
  providers: [ConfigService],
  exports: [ConfigService],
})
export class ConfigModule {
  static forRoot(options?: ConfigModuleOptions): DynamicModule {
    void options;
    return {
      module: ConfigModule,
      global: true,
      providers: [ConfigService],
      exports: [ConfigService],
    };
  }
}

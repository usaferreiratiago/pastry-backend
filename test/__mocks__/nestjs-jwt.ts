/* eslint-disable @typescript-eslint/no-unused-vars */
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

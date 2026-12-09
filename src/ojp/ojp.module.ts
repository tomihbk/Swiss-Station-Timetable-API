import { Global, Module } from '@nestjs/common';
import { OjpClient } from './ojp.client';

@Global()
@Module({
  providers: [OjpClient],
  exports: [OjpClient],
})
export class OjpModule {}

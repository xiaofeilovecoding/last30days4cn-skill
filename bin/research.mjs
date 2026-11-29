#!/usr/bin/env node
import { runCli } from '../lib/cli.mjs';
import { secretValues } from '../lib/research.mjs';

runCli('china').catch(error => {
  const message = secretValues(process.env).reduce((text, secret) =>
    text.replaceAll(secret, '[已隐藏]'), error instanceof Error ? error.message : '研究执行失败');
  process.stderr.write(message.replace(/[\u0000-\u001f\u007f]/g, ' ') + '\n');
  process.exitCode = 2;
});

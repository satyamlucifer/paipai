import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseSms } from '../src/capture/sms';

// Optional parser checks against private real bank SMS. Instructions: tests/fixtures/sms/README.md.
// The JSON files are gitignored, so your messages stay on this Mac.
const dir='tests/fixtures/sms';
const files=readdirSync(dir).filter(f=>f.endsWith('.json')).sort();
describe.skipIf(!files.length&&!process.env.REAL_SMS_FIXTURES)('parser on real bank SMS',()=>{
  it('has at least 3 real samples',()=>expect(files.length,'TODO(me): add 3–5 real SMS as JSON files in tests/fixtures/sms (see README.md)').toBeGreaterThanOrEqual(3));
  for(const file of files){
    const sample=JSON.parse(readFileSync(`${dir}/${file}`,'utf8')) as {body:string;expected:object};
    it(file,()=>expect(parseSms(sample.body)).toMatchObject(sample.expected));
  }
});

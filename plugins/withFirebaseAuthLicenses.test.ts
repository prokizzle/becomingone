import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { writeFirebaseAuthLicenses } = require('./withFirebaseAuthLicenses');
const appJson = require('../app.json');

const ids = ['PCSDKToS', '7546fd760989f8b6ad8de53f6c981adb', '2895aeae23f1ae6eaa282fe471e528c6'];

function readLicense(root: string, id: string) {
  return JSON.parse(fs.readFileSync(path.join(root, 'config', 'licenses', `${id}.json`), 'utf8'));
}

describe('withFirebaseAuthLicenses', () => {
  it('writes the text of each license id Firebase Auth’s Android dependencies name', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fa-licenses-'));
    writeFirebaseAuthLicenses(root);
    for (const id of ids) {
      const license = readLicense(root, id);
      expect(license.hash).toBe(id);
      expect(license.url).toMatch(/^https:\/\//);
      expect(license.content.length).toBeGreaterThan(100);
    }
    expect(readLicense(root, 'PCSDKToS').content).toMatch(
      /^Play Core Software Development Kit Terms of Service\n\nLast modified: September 24, 2020\n/,
    );
    expect(readLicense(root, ids[1]).content).toMatch(/^Play Integrity API Terms of Service\n\nLast modified: May 20, 2024\n/);
    expect(readLicense(root, ids[2]).content).toMatch(/Copyright \(c\) 2009 The Go Authors/);
  });

  it('is listed before withMobileNotices, so its writer runs after that one empties the directory', () => {
    const names = appJson.expo.plugins.map((p: string | [string]) => (Array.isArray(p) ? p[0] : p));
    const ours = names.indexOf('./plugins/withFirebaseAuthLicenses');
    expect(ours).toBeGreaterThanOrEqual(0);
    expect(ours).toBeLessThan(names.indexOf('./scripts/shared/withMobileNotices.cjs'));
  });
});

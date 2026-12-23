import crypto from 'node:crypto';
import { loadBusinessConfig } from '@orb/config';
import { privacyNotice, type PrivacyNotice } from '@orb/shared';

/**
 * A SHA-256 fingerprint of every word the applicant reads, in the order shown. Stored
 * with each acceptance, it proves later exactly which text was accepted: the version
 * label alone cannot, since wording or the business name could change under it.
 */
export function noticeFingerprint(notice: PrivacyNotice): string {
  // Every field is named here. A field added to the notice later lands in `rest`, which
  // must be empty, so typecheck fails until the new field is part of the fingerprint
  const { version, title, summary, sections, acceptLabel, ...rest } = notice;
  const unhashed: Record<string, never> = rest;
  void unhashed;
  const shown = [
    version,
    title,
    summary,
    ...sections.flatMap(({ heading, body, ...sectionRest }) => {
      const unhashedInSection: Record<string, never> = sectionRest;
      void unhashedInSection;
      return [heading, body];
    }),
    acceptLabel,
  ];
  // JSON keeps the parts apart, so moving words between them changes the fingerprint
  const digest = crypto.createHash('sha256').update(JSON.stringify(shown), 'utf8').digest('hex');
  return `sha256:${digest}`;
}

/**
 * The notice an applicant of this business is shown, with its fingerprint. The business
 * is the data controller named in it, so a config that fails to load is an error, never
 * a fallback name.
 */
export function noticeForBusiness(businessId: string): {
  notice: PrivacyNotice;
  fingerprint: string;
} {
  const config = loadBusinessConfig(businessId);
  const notice = privacyNotice(config.displayName ?? config.name);
  return { notice, fingerprint: noticeFingerprint(notice) };
}

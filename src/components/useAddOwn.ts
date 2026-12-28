// "Add music from this phone": choose files or a folder, copy them in, say what came of it (data/ownMusic.ts).
import { useCallback } from 'react';
import { useActionSheet } from './ActionSheet';
import { useT } from '../i18n';
import { log } from '../data/applog';
import { batchOf } from '../data/downloads';
import { addOwn, canPickFolder, OWN_KEY, pickFiles, pickFolder } from '../data/ownMusic';

export function useAddOwn() {
  const t = useT();
  const sheet = useActionSheet();
  return useCallback(
    (playlist?: string) => {
      const go = async (folder: boolean) => {
        let picked: Awaited<ReturnType<typeof pickFiles>>;
        try {
          picked = await (folder ? pickFolder() : pickFiles());
        } catch (e) {
          log('error', `own files, choosing: ${String((e as Error)?.message ?? e).slice(0, 160)}`);
          return sheet.toast(t('own.pickFailed'));
        }
        if (!picked) return;
        if (!picked.length) return sheet.toast(t('own.noMusic'));
        if (batchOf(OWN_KEY)) return sheet.toast(t('own.busy'));
        sheet.toast(t('own.adding', { n: picked.length }));
        const r = await addOwn(picked, playlist);
        const said = [
          r.added.length ? t('own.added', { n: r.added.length }) : '',
          r.had ? t('own.had', { n: r.had }) : '',
          r.failed ? t('own.failed', { n: r.failed }) : '',
        ].filter(Boolean);
        if (said.length) sheet.toast(said.join(' · '));
      };
      if (batchOf(OWN_KEY)) return sheet.toast(t('own.busy'));
      if (!canPickFolder) return void go(false);
      sheet.openActions({ title: t('own.add'), icon: 'phone-portrait-outline' }, [
        { label: t('own.files'), icon: 'musical-notes-outline', run: () => go(false) },
        { label: t('own.folder'), icon: 'folder-open-outline', run: () => go(true) },
      ]);
    },
    [sheet, t]
  );
}

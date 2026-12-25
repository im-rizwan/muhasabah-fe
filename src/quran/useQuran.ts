import { useEffect, useState } from 'react';
import { useQuranFont } from './font';
import { loadEnglish, loadQuran, type QuranTexts, type Translation } from './text';

export interface Quran {
  texts: QuranTexts;
  translation: Translation;
}

let kept: Quran | null = null;

/**
 * The words and their font, for a screen that shows them. Null until all of it is there: the Arabic is never drawn in
 * another font for a moment. `failed` is for the web, which fetches them the first time.
 */
export function useQuran(): { quran: Quran | null; failed: boolean; retry: () => void } {
  const font = useQuranFont();
  const [quran, setQuran] = useState(kept);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (quran) return undefined;
    let here = true;
    Promise.all([loadQuran(), loadEnglish()]).then(
      ([texts, translation]) => {
        kept = { texts, translation };
        if (here) setQuran(kept);
      },
      () => here && setFailed(true)
    );
    return () => {
      here = false;
    };
  }, [quran, tries]);
  return {
    quran: font.loaded ? quran : null,
    failed: failed || font.failed,
    retry: () => {
      setFailed(false);
      setTries((n) => n + 1);
    },
  };
}

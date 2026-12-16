'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState, useTransition } from 'react';
import { setPreference } from './actions';
import styles from './PreferenceGroup.module.css';

type PreferenceGroupProps = {
  setting: 'locale' | 'currency';
  legend: string;
  options: { value: string; label: string }[];
  current: string;
  hint?: string;
};

type Status = 'idle' | 'saving' | 'saved' | 'failed';

/** A titled set of radio buttons that saves the choice as soon as it changes. */
export function PreferenceGroup({ setting, legend, options, current, hint }: PreferenceGroupProps) {
  const t = useTranslations('settings.save');
  const [selected, setSelected] = useState(current);
  const [status, setStatus] = useState<Status>('idle');
  // When the server sends a different saved value (e.g. it was changed in another tab), show that one.
  // React's "adjust state when a prop changes" pattern: compare during render, no effect needed.
  const [lastCurrent, setLastCurrent] = useState(current);
  if (current !== lastCurrent) {
    setLastCurrent(current);
    setSelected(current);
  }
  const [, startTransition] = useTransition();
  const latest = useRef(0); // numbers each save, so a slow answer to an older click can't overwrite a newer one

  function choose(value: string) {
    const previous = selected;
    const request = ++latest.current;
    setSelected(value); // show the new choice right away
    setStatus('saving');
    startTransition(async () => {
      let ok = false;
      try {
        ok = (await setPreference(setting, value)).ok;
      } catch {
        // No connection or the server failed: treated like a refused value below.
      }
      if (request !== latest.current) return; // the reader has clicked again since; that save decides
      if (ok) {
        setStatus('saved');
      } else {
        setSelected(previous);
        setStatus('failed');
      }
    });
  }

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      {hint && <p className={styles.hint}>{hint}</p>}
      <div className={styles.options}>
        {options.map((option) => (
          <label key={option.value} className={styles.option}>
            <input
              type="radio"
              name={setting}
              value={option.value}
              checked={selected === option.value}
              onChange={() => choose(option.value)}
              className={styles.radio}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      <p role="status" className={status === 'failed' ? styles.statusFailed : styles.status}>
        {status === 'idle' ? '' : t(status)}
      </p>
    </fieldset>
  );
}

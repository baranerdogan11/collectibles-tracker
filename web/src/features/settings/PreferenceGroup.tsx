'use client';

import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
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
  const [, startTransition] = useTransition();

  function choose(value: string) {
    const previous = selected;
    setSelected(value); // show the new choice right away
    setStatus('saving');
    startTransition(async () => {
      let ok = false;
      try {
        ok = (await setPreference(setting, value)).ok;
      } catch {
        // No connection or the server failed: treated like a refused value below.
      }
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

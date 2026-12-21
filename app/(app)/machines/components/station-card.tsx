'use client';

import { useState, type RefObject } from 'react';
import { useTranslations } from 'next-intl';
import {
  MAX_LB,
  MAX_REPS,
  getVariant,
  machineKey,
  stationIndex,
  suggestion,
  variantName,
  type MachineSetupRecord,
  type PreviousResult,
  type StationId,
  type Variant,
} from '@/lib/machines';
import { formatEntryNumber, type Entry, type MachineDraft } from '@/lib/machines-state';
import { MachineSetup, type PhotoActionResult, type SetupFormValues } from './machine-setup';
import styles from '../tracker.module.css';

interface Props {
  draft: MachineDraft;
  station: StationId;
  variant: Variant;
  machineNumber: string;
  setup: MachineSetupRecord | null;
  previous: PreviousResult | null;
  photoUrl: string | null;
  entry: Entry;
  formError: string | null;
  logging: boolean;
  disabled?: boolean;
  occupiedNotice: string | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onEntryChange: (field: keyof Entry, value: string | boolean) => void;
  onLog: () => void;
  onSwap: () => void;
  onChooseAnother: () => void;
  onMoveToEnd: () => void;
  onSaveSetup: (values: SetupFormValues) => Promise<'ok' | 'invalid' | 'conflict' | 'error'>;
  onSwitchMachine: (machineNumber: string) => Promise<'ok' | 'invalid' | 'conflict' | 'error'>;
  onPickPhoto: (file: File) => Promise<PhotoActionResult>;
  onRotatePhoto: () => Promise<PhotoActionResult>;
  onRemovePhoto: () => Promise<PhotoActionResult>;
}

export function StationCard({
  draft,
  station,
  variant,
  machineNumber,
  setup,
  previous,
  photoUrl,
  entry,
  formError,
  logging,
  disabled = false,
  occupiedNotice,
  headingRef,
  onEntryChange,
  onLog,
  onSwap,
  onChooseAnother,
  onMoveToEnd,
  onSaveSetup,
  onSwitchMachine,
  onPickPhoto,
  onRotatePhoto,
  onRemovePhoto,
}: Props) {
  const t = useTranslations('machines.workout');
  const setupT = useTranslations('machines.setup');
  const [occupiedOpen, setOccupiedOpen] = useState(false);
  const variantDef = getVariant(station, variant);
  const name = variantDef.name;
  const stationSets = draft.sets.filter((s) => s.station === station);
  const totalLogged = draft.sets.length;
  const otherVariant: Variant = variant === 'standard' ? 'alternative' : 'standard';
  const otherName = variantName(station, otherVariant);
  const proposal = previous
    ? suggestion(previous.sets, {
        stepLb: setup?.stepLb ?? null,
        stackPinsLb: setup?.stackPinsLb ?? [],
      })
    : null;
  const previousText = previous
    ? previous.sets.map((s) => `${formatEntryNumber(s.lb)} ${t('lbUnit')} × ${s.reps}`).join(', ')
    : '';
  const summaryParts: string[] = [];
  if (setup?.seat) summaryParts.push(setupT('seatValue', { value: setup.seat }));
  if (setup?.adjustments) summaryParts.push(setup.adjustments);
  if (machineNumber) summaryParts.push(setupT('machineValue', { value: machineNumber }));
  const setNumber = stationSets.length + 1;
  const weightId = `weight-${station}`;
  const repsId = `reps-${station}`;
  const easyId = `easy-${station}`;
  const setupKey = machineKey(station, variant, machineNumber);

  return (
    <section className={styles.card} aria-labelledby="station-heading">
      <p className={styles.eyebrow}>
        {t('stationOf', { current: stationIndex(station) + 1 })} ·{' '}
        {t('setsLogged', { count: totalLogged })}
      </p>
      <h2 id="station-heading" ref={headingRef} tabIndex={-1} className={styles.stationTitle}>
        {name}
      </h2>

      {photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- device-local blob URL, not optimizable by next/image
        <img src={photoUrl} alt={setupT('photoAlt', { name })} className={styles.photo} />
      )}
      <p className={styles.cue}>{variantDef.cue}</p>
      {summaryParts.length > 0 && <p className={styles.setupSummary}>{summaryParts.join(' · ')}</p>}

      <div className={styles.previousBox}>
        {previous ? (
          <>
            <p className={styles.previousLine}>{t('previous', { sets: previousText })}</p>
            {stationSets.length === 0 && proposal && (
              <p className={proposal.up ? styles.suggestUp : styles.hint}>
                {proposal.up
                  ? t('suggestUp', { lb: formatEntryNumber(proposal.lb) })
                  : t('suggestHold')}
              </p>
            )}
          </>
        ) : (
          <p className={styles.hint}>{t('firstVisit')}</p>
        )}
      </div>

      {stationSets.length > 0 && (
        <ul className={styles.doneSets} aria-label={setupT('summary')}>
          {stationSets.map((set, i) => (
            <li key={set.localId} className={styles.doneSet}>
              <strong>
                {t('setDone', {
                  number: i + 1,
                  lb: formatEntryNumber(set.lb),
                  reps: set.reps,
                })}
              </strong>
              {set.easy === true && (
                <span className={styles.effortTag}>{t('effortConfirmed')}</span>
              )}
            </li>
          ))}
        </ul>
      )}

      <form
        className={styles.logForm}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onLog();
        }}
      >
        <h3 className={styles.subheading}>{t('setLabel', { number: setNumber })}</h3>
        <div className={styles.pair}>
          <label className={styles.field} htmlFor={weightId}>
            <span>{t('weightLabel')}</span>
            <input
              id={weightId}
              name="lb"
              type="number"
              inputMode="decimal"
              step="any"
              min="0.01"
              max={MAX_LB}
              required
              autoComplete="off"
              enterKeyHint="done"
              value={entry.lb}
              onChange={(e) => onEntryChange('lb', e.target.value)}
              disabled={logging || disabled}
            />
          </label>
          <label className={styles.field} htmlFor={repsId}>
            <span>{t('repsLabel')}</span>
            <input
              id={repsId}
              name="reps"
              type="number"
              inputMode="numeric"
              step="1"
              min="1"
              max={MAX_REPS}
              required
              autoComplete="off"
              enterKeyHint="done"
              value={entry.reps}
              onChange={(e) => onEntryChange('reps', e.target.value)}
              disabled={logging || disabled}
            />
          </label>
        </div>
        <label className={styles.checkRow} htmlFor={easyId}>
          <input
            id={easyId}
            name="easy"
            type="checkbox"
            checked={entry.easy}
            onChange={(e) => onEntryChange('easy', e.target.checked)}
            disabled={logging || disabled}
          />
          <span>{t('easyLabel')}</span>
        </label>
        {formError && (
          <p role="alert" className={styles.errorText}>
            {formError}
          </p>
        )}
        <button type="submit" className={styles.primaryButton} disabled={logging || disabled}>
          {logging ? t('logging') : t('logSet', { number: setNumber })}
        </button>
      </form>

      {stationSets.length === 0 ? (
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={onSwap}
          disabled={logging || disabled}
        >
          {t('swapTo', { name: otherName })}
        </button>
      ) : (
        <p className={styles.hint}>{t('swapLocked')}</p>
      )}

      <div className={styles.occupiedBlock}>
        <button
          type="button"
          className={styles.linkButton}
          aria-expanded={occupiedOpen}
          aria-controls="occupied-actions"
          onClick={() => setOccupiedOpen((open) => !open)}
        >
          {t('occupied')}
        </button>
        {occupiedOpen && (
          <div id="occupied-actions" className={styles.buttonRow}>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => {
                setOccupiedOpen(false);
                onChooseAnother();
              }}
              disabled={logging || disabled}
            >
              {t('occupiedChoose')}
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => {
                setOccupiedOpen(false);
                onMoveToEnd();
              }}
              disabled={logging || disabled}
            >
              {t('occupiedMoveEnd')}
            </button>
          </div>
        )}
        {occupiedNotice && (
          <p role="status" className={styles.hint}>
            {occupiedNotice}
          </p>
        )}
      </div>

      <details className={styles.setupDetails}>
        <summary>{setupT('summary')}</summary>
        <MachineSetup
          key={setupKey}
          machineNumber={machineNumber}
          setup={setup}
          photoUrl={photoUrl}
          hasSets={stationSets.length > 0}
          disabled={disabled}
          onSaveSetup={onSaveSetup}
          onSwitchMachine={onSwitchMachine}
          onPickPhoto={onPickPhoto}
          onRotatePhoto={onRotatePhoto}
          onRemovePhoto={onRemovePhoto}
        />
      </details>
    </section>
  );
}

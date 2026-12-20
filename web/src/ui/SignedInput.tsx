// A number field that can go negative (fork change signed-input): iOS's decimal
// keypad has no minus key, so a ± button inside the field's end flips the sign of
// the typed text. The button never takes focus, so the keypad stays open and a
// field that saves on blur does not save half-way.
import { forwardRef, useRef, type InputHTMLAttributes } from 'react'
import { t } from '../lib/i18n'
import { Input } from './Field'

export interface SignedInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: string
  onValueChange: (text: string) => void
}

/** "3" → "-3", "-3" → "3", "+3" → "-3", "" → "-". */
export function flipSign(text: string): string {
  const s = text.trimStart()
  if (/^[-−–]/.test(s)) return s.slice(1)
  return '-' + s.replace(/^\+/, '')
}

export const SignedInput = forwardRef<HTMLInputElement, SignedInputProps>(function SignedInput({ value, onValueChange, className, inputMode = 'decimal', ...props }, ref) {
  const negative = /^\s*[-−–]/.test(value)
  const own = useRef<HTMLInputElement | null>(null)
  const setRef = (el: HTMLInputElement | null) => {
    own.current = el
    if (typeof ref === 'function') ref(el)
    else if (ref) ref.current = el
  }
  return (
    <span className={`relative inline-flex${className ? ` ${className}` : ''}`} data-signed-input>
      <Input ref={setRef} {...props} inputMode={inputMode} value={value} onChange={(e) => onValueChange(e.target.value)} className="pe-9 pointer-coarse:pe-11" />
      <button type="button" tabIndex={-1} aria-label={negative ? t('Make positive') : t('Make negative')} aria-pressed={negative}
        disabled={props.disabled}
        onPointerDown={(e) => e.preventDefault()}
        // An unfocused field takes the focus, so a field that saves on blur still saves the flip.
        onClick={() => { onValueChange(flipSign(value)); if (document.activeElement !== own.current) own.current?.focus() }}
        className="absolute inset-y-0 inset-e-0 flex w-9 items-center justify-center rounded-e-control text-body font-medium text-default hover:bg-hover pointer-coarse:w-11 disabled:opacity-50"
        data-signed-toggle>±</button>
    </span>
  )
})

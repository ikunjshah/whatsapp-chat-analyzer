import { useSyncExternalStore } from 'react'

/** True while the media query matches; updates live as the window resizes. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(query)
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** Phones: below Tailwind's `sm` breakpoint. */
export const useIsPhone = () => useMedia('(max-width: 639.98px)')

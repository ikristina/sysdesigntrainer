// Light or dark: the choice is remembered, and the first visit follows the OS setting.
// The colors live in tokens.css under :root[data-theme='dark'].
import { create } from 'zustand'
import { load, save } from './storage'

export type Theme = 'light' | 'dark'
const KEY = 'sysdesign.theme'
const initial = (): Theme =>
  load<Theme | null>(KEY, null) ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

const apply = (t: Theme) => { document.documentElement.dataset.theme = t }

export const useTheme = create<{ theme: Theme }>(() => ({ theme: initial() }))
apply(useTheme.getState().theme) // on import, before React renders, so there is no light flash

export function toggleTheme() {
  const theme: Theme = useTheme.getState().theme === 'dark' ? 'light' : 'dark'
  useTheme.setState({ theme })
  apply(theme)
  save(KEY, theme)
}

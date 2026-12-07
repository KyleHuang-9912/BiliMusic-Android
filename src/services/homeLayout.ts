import { create } from 'zustand'

/**
 * Which blocks the home page shows. Both default to on and are remembered per
 * device: a listener who only wants search can turn the rest off, and the home
 * page then keeps the search box alone (centred — see `data-home-blank`).
 */
export type HomeLayoutSection = 'recent' | 'recommend'

const keys: Record<HomeLayoutSection, string> = {
  recent: 'home-recent-visible',
  recommend: 'home-recommend-visible',
}

const read = (section: HomeLayoutSection) => {
  try { return localStorage.getItem(keys[section]) !== 'false' } catch { return true }
}

type HomeLayoutState = { recent: boolean; recommend: boolean; setVisible: (section: HomeLayoutSection, visible: boolean) => void }

export const useHomeLayout = create<HomeLayoutState>(() => ({
  recent: read('recent'),
  recommend: read('recommend'),
  setVisible: (section, visible) => {
    try { localStorage.setItem(keys[section], String(visible)) } catch { /* private mode */ }
    useHomeLayout.setState({ [section]: visible } as Pick<HomeLayoutState, HomeLayoutSection>)
  },
}))

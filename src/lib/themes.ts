/** Built-in themes. The look of each lives in styles/themes.css (data-theme blocks); this list drives the pickers and the command palette. */
export interface Theme {
  id: string
  name: string
  blurb: string
  /** Default accent applied when the theme is picked (the user can still override the accent afterwards). */
  accent: string
  /** [background, card, accent] for the little preview tile. */
  preview: [string, string, string]
}

export const THEMES: readonly Theme[] = [
  { id: 'mintis', name: 'Mintis', blurb: 'Near-black with a warm orange spark.', accent: '#FF8A1F', preview: ['#0b0b0c', '#151517', '#FF8A1F'] },
  { id: 'midnight', name: 'Midnight', blurb: 'Deep navy, cool blue.', accent: '#4C8DFF', preview: ['#070a10', '#0f1621', '#4C8DFF'] },
  { id: 'forest', name: 'Forest', blurb: 'Mossy dark, emerald glow.', accent: '#3DDC84', preview: ['#080c09', '#111812', '#3DDC84'] },
  { id: 'sakura', name: 'Sakura', blurb: 'Soft plum with pink blossoms.', accent: '#FF6FA5', preview: ['#0f0a0c', '#1a1115', '#FF6FA5'] },
  { id: 'violet', name: 'Violet', blurb: 'Ultraviolet nights.', accent: '#A66BFF', preview: ['#0a080f', '#15101e', '#A66BFF'] },
  { id: 'crimson', name: 'Crimson', blurb: 'Ember red, built for PvP.', accent: '#FF4D4D', preview: ['#0d0808', '#1a1010', '#FF4D4D'] },
  { id: 'gold', name: 'Gold', blurb: 'Warm bronze and bright gold.', accent: '#FFC83D', preview: ['#0c0a06', '#19150d', '#FFC83D'] },
  { id: 'aqua', name: 'Aqua', blurb: 'Glacier teal.', accent: '#2DD4D0', preview: ['#060d0e', '#0f1a1c', '#2DD4D0'] }
]

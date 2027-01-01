/** Made by scripts/content-plugin.ts from the files in `content/`. */
declare module 'virtual:content' {
  export const site: import('./schema').Site
  export const projects: import('./schema').Project[]
  export const roles: import('./schema').Entry[]
  export const awards: import('./schema').Entry[]
  export const skills: import('./schema').Skills
}

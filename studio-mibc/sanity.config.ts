import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {schemaTypes} from './schemaTypes'

const SITE = 'https://mibc-site.tanbinislam35.workers.dev'

export default defineConfig({
  name: 'default',
  title: 'MIBC Journal',

  projectId: 'vl34rg4k',
  dataset: 'production',

  plugins: [
    structureTool({
      structure: (S) =>
        S.list().title('Journal').items([
          S.documentTypeListItem('story')
            .title('Stories')
            .child(
              S.documentTypeList('story')
                .title('Stories')
                .defaultOrdering([{field: 'publishedAt', direction: 'desc'}]),
            ),
        ]),
    }),
  ],

  schema: {
    types: schemaTypes,
  },

  document: {
    // The "Open preview" link in a story's menu. It works once the story is published.
    productionUrl: async (previous, {document}) => {
      const slug = (document.slug as {current?: string} | undefined)?.current
      return slug ? `${SITE}/article?s=${encodeURIComponent(slug)}` : previous
    },
  },
})

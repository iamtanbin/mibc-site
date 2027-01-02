import {defineArrayMember, defineField, defineType} from 'sanity'

// One Journal story. The website reads these fields in worker/journal.mjs, so a
// field renamed here must be renamed there too.

const SECTIONS = ['News', 'Features', 'Guides', 'Opinion']

const alt = defineField({
  name: 'alt',
  title: 'Describe the photo',
  type: 'string',
  description: 'For people who cannot see it. Example: Students presenting to a panel of judges.',
  validation: (rule) => rule.required(),
})

export const story = defineType({
  name: 'story',
  title: 'Story',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Headline',
      type: 'string',
      validation: (rule) => [rule.required(), rule.max(90).warning('Shorter headlines look better, aim for under 90 letters')],
    }),
    defineField({
      name: 'slug',
      title: 'Web address',
      type: 'slug',
      description: 'Press Generate. Do not change it after publishing, or links people shared will stop working.',
      options: {source: 'title', maxLength: 80},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'dek',
      title: 'Summary',
      type: 'text',
      rows: 3,
      description: 'One or two sentences under the headline. Also shown when the link is shared.',
      validation: (rule) => [rule.required(), rule.max(220).warning('Keep the summary under 220 letters')],
    }),
    defineField({
      name: 'section',
      title: 'Section',
      type: 'string',
      options: {list: SECTIONS, layout: 'radio', direction: 'horizontal'},
      initialValue: 'News',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'author',
      title: 'Author',
      type: 'string',
      initialValue: 'MIBC Editorial Team',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'publishedAt',
      title: 'Date',
      type: 'datetime',
      description: 'Pick a future time and press Publish to schedule the story. It stays hidden until then.',
      initialValue: () => new Date().toISOString(),
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'image',
      title: 'Cover photo',
      type: 'image',
      description: 'A wide photo, at least 1600 pixels across.',
      fields: [alt, defineField({name: 'credit', title: 'Photo credit', type: 'string'})],
      validation: (rule) => rule.required().assetRequired(),
    }),
    defineField({
      name: 'body',
      title: 'Story',
      type: 'array',
      description: 'You can paste from Google Docs. Large headings become the contents list beside the story.',
      of: [
        defineArrayMember({
          type: 'block',
          styles: [
            {title: 'Text', value: 'normal'},
            {title: 'Large heading', value: 'h2'},
            {title: 'Small heading', value: 'h3'},
            {title: 'Quote', value: 'blockquote'},
          ],
          lists: [
            {title: 'Bullets', value: 'bullet'},
            {title: 'Numbers', value: 'number'},
          ],
          marks: {
            decorators: [
              {title: 'Bold', value: 'strong'},
              {title: 'Italic', value: 'em'},
            ],
            annotations: [
              {
                name: 'link',
                title: 'Link',
                type: 'object',
                fields: [
                  defineField({
                    name: 'href',
                    title: 'Address',
                    type: 'url',
                    validation: (rule) => rule.required().uri({scheme: ['https', 'http', 'mailto']}),
                  }),
                ],
              },
            ],
          },
        }),
        defineArrayMember({
          type: 'image',
          title: 'Photo',
          fields: [alt, defineField({name: 'caption', title: 'Caption', type: 'string'})],
          validation: (rule) => rule.assetRequired(),
        }),
      ],
      validation: (rule) => rule.required().min(1),
    }),
    defineField({
      name: 'tags',
      title: 'Tags',
      type: 'array',
      of: [defineArrayMember({type: 'string'})],
      options: {layout: 'tags'},
      description: 'Event names or topics. Press Enter after each one.',
      validation: (rule) => rule.unique().max(6),
    }),
    defineField({
      name: 'source',
      title: 'Further reading',
      type: 'object',
      description: 'Optional link shown at the end of the story.',
      options: {collapsible: true, collapsed: true},
      fields: [
        defineField({name: 'label', title: 'Link text', type: 'string'}),
        defineField({
          name: 'url',
          title: 'Address',
          type: 'url',
          validation: (rule) => rule.uri({scheme: ['https', 'http']}),
        }),
      ],
    }),
  ],
  orderings: [
    {title: 'Newest first', name: 'newest', by: [{field: 'publishedAt', direction: 'desc'}]},
  ],
  preview: {
    select: {title: 'title', section: 'section', date: 'publishedAt', media: 'image'},
    prepare: ({title, section, date, media}) => ({
      title: title || 'Untitled story',
      subtitle: [section, date && new Date(date).toLocaleDateString('en-GB')].filter(Boolean).join(', '),
      media,
    }),
  },
})

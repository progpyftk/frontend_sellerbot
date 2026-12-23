<template>
  <div class="tiptap-wrapper">
    <div v-if="!readonly" class="tools" role="group" aria-label="Formatação de texto">
      <div v-for="(group, index) in groups" :key="index" class="tools-group">
        <button v-for="tool in group" :key="tool.label" type="button"
          :aria-label="tool.label" :title="tool.label"
          :aria-pressed="tool.mark ? !!editor?.isActive(tool.mark, tool.attrs) : undefined"
          :disabled="!editor || (tool.history && !editor.can()[tool.command]())"
          @mousedown.prevent @click="editor.chain().focus()[tool.command](tool.attrs).run()">
          <strong v-if="tool.attrs">H{{ tool.attrs.level }}</strong>
          <q-icon v-else :name="tool.icon" size="19px" />
        </button>
      </div>
      <q-btn v-if="templateFields" class="q-ml-auto" flat dense no-caps icon="data_object" label="Inserir campo" color="primary">
        <q-menu no-refocus anchor="bottom right" self="top right" max-height="45vh">
          <q-list class="variable-menu" dense>
            <template v-for="section in sections" :key="section.label">
              <q-item-label header>{{ section.label }}</q-item-label>
              <q-item v-for="field in section.items" :key="field.name" v-close-popup clickable
                @click="editor.chain().focus().insertContent(token(field.name)).run()">
                <q-item-section>
                  <q-item-label>{{ field.label }}</q-item-label>
                  <q-item-label caption>{{ token(field.name) }}</q-item-label>
                </q-item-section>
              </q-item>
            </template>
          </q-list>
        </q-menu>
      </q-btn>
    </div>
    <editor-content :editor="editor" class="writing" />
    <div v-if="!readonly" class="footer">
      <span v-if="templateFields && !receipt">Para criar outro campo, digite <code v-pre>{{nome_do_campo}}</code>.</span>
      <span class="count">{{ words }} {{ words === 1 ? 'palavra' : 'palavras' }}</span>
    </div>
  </div>
</template>

<script>
export const receiptFields = ['cliente', 'data_hoje', 'cidade_foro', 'valor_recebido', 'descricao_servico']

export function confirmDiscard(quasar, dirty, proceed) {
  if (!dirty) return proceed()
  quasar.dialog({
    title: 'Descartar alterações?',
    message: 'Você perderá as alterações que ainda não salvou.',
    ok: { label: 'Descartar', color: 'negative', noCaps: true },
    cancel: { label: 'Voltar à edição', flat: true, noCaps: true },
    focus: 'cancel',
  }).onOk(proceed)
}

export function documentText(node) {
  if (node?.type === 'text') return node.text || ''
  return node?.content?.map(documentText).join(['paragraph', 'heading'].includes(node.type) ? '' : ' ') || ''
}

export function reviewHint(content) {
  const text = documentText(content)
  if (!text.trim()) return 'Escreva o conteúdo do documento.'
  if (text.includes('{{')) return 'Substitua os campos entre chaves antes de finalizar. O documento pode ser salvo como rascunho.'
  if (/⚠\uFE0F?\s*PREENCHER/.test(text)) return 'Procure “PREENCHER” no texto e informe os dados da Krivus antes de finalizar.'
  return ''
}
</script>

<script setup>
import { computed, watch } from 'vue'
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Typography from '@tiptap/extension-typography'
import Placeholder from '@tiptap/extension-placeholder'
import { VARIABLE_CATALOG, buildWizardFields } from 'src/utils/krivusVariables'

const props = defineProps({
  modelValue: { type: Object, default: () => null },
  readonly: { type: Boolean, default: false },
  placeholder: { type: String, default: 'Escreva aqui…' },
  templateFields: Boolean,
  receipt: Boolean,
})
const emit = defineEmits(['update:modelValue'])
const groups = [
  [
    { label: 'Desfazer', icon: 'undo', command: 'undo', history: true },
    { label: 'Refazer', icon: 'redo', command: 'redo', history: true },
  ],
  [
    { label: 'Negrito', icon: 'format_bold', mark: 'bold', command: 'toggleBold' },
    { label: 'Itálico', icon: 'format_italic', mark: 'italic', command: 'toggleItalic' },
    { label: 'Tachado', icon: 'strikethrough_s', mark: 'strike', command: 'toggleStrike' },
  ],
  [1, 2, 3].map(level => ({ label: 'Título ' + level, mark: 'heading', command: 'toggleHeading', attrs: { level } })),
  [
    { label: 'Lista com marcadores', icon: 'format_list_bulleted', mark: 'bulletList', command: 'toggleBulletList' },
    { label: 'Lista numerada', icon: 'format_list_numbered', mark: 'orderedList', command: 'toggleOrderedList' },
    { label: 'Citação', icon: 'format_quote', mark: 'blockquote', command: 'toggleBlockquote' },
    { label: 'Linha divisória', icon: 'horizontal_rule', command: 'setHorizontalRule' },
  ],
]
const sections = computed(() => {
  const { autoVars, clientFields, docFields } = buildWizardFields(props.receipt ? receiptFields : Object.keys(VARIABLE_CATALOG))
  return [
    { label: 'Preenchimento automático', items: autoVars },
    { label: 'Cadastro do cliente', items: clientFields },
    { label: 'Dados do documento', items: docFields },
  ].filter(section => section.items.length)
})
const token = name => '{{' + name + '}}'
const words = computed(() => documentText(props.modelValue).match(/\S+/g)?.length || 0)
// Rascunhos antigos podem conter nós de texto vazios que o ProseMirror rejeita.
function cleanContent(node) {
  if (!node.content) return node
  const content = node.content.filter(child => child.type !== 'text' || child.text).map(cleanContent)
  return { ...node, content }
}
const normalize = value => value?.type === 'doc' ? cleanContent(value) : ''

const editor = useEditor({
  content: normalize(props.modelValue),
  editable: !props.readonly,
  editorProps: { attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': props.templateFields ? 'Texto do modelo' : 'Texto do documento' } },
  extensions: [
    StarterKit.configure({ link: { openOnClick: false } }),
    Typography,
    Placeholder.configure({ placeholder: props.placeholder }),
  ],
  onUpdate({ editor }) {
    emit('update:modelValue', editor.getJSON())
  },
})

watch(() => props.modelValue, value => {
  if (!editor.value) return
  if (JSON.stringify(editor.value.getJSON()) !== JSON.stringify(value)) {
    editor.value.commands.setContent(normalize(value), { emitUpdate: false })
  }
})
watch(() => props.readonly, value => editor.value?.setEditable(!value, false))
</script>

<style scoped>
.tiptap-wrapper { border: 1px solid #becdd7; border-radius: 13px; background: white; color: #10283a; }
.tiptap-wrapper:focus-within { border-color: #a41e55; box-shadow: 0 0 0 3px #a41e5512; }
.tools, .tools-group, .footer { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
.tools { padding: 7px; border-radius: 12px 12px 0 0; background: #f5f7fa; border-bottom: 1px solid #dfe6eb; }
.tools-group { gap: 1px; padding-right: 4px; }
.tools-group + .tools-group { border-left: 1px solid #d7e0e6; padding-left: 5px; }
.tools button:not(.q-btn) { display: grid; place-content: center; font: inherit; color: #344f62; font-size: 13px; height: 34px; width: 34px; background: none; border: 0; border-radius: 8px; cursor: pointer; }
.tools button:not(.q-btn):enabled:hover { background: #e4eaf0; }
.tools button:not(.q-btn)[aria-pressed=true] { color: #fff; background: #a41e55; }
.tools button:disabled { opacity: .38; }
.tools button:focus-visible { outline: 2px solid #a41e55; outline-offset: 1px; }
.variable-menu { width: min(310px,85vw); color: #10283a; font-family: Manrope, sans-serif; }
.variable-menu .q-item { min-height: 50px; }
.variable-menu .q-item__label--header { color: #087968; font-weight: 750; }
.writing { max-height: 44dvh; overflow-y: auto; }
.writing :deep(.ProseMirror) {
  padding: clamp(15px, 3vw, 28px); min-height: min(240px, 35dvh); outline: none;
  font: 450 15px/1.75 Manrope, sans-serif; color: #10283a; overflow-wrap: anywhere;
}
.writing :deep(.ProseMirror :is(h1,h2,h3)) { margin: .8em 0 .4em; font: 800 1.5em/1.3 Manrope, sans-serif; letter-spacing: -.025em; }
.writing :deep(.ProseMirror h2) { font-size: 1.25em; }
.writing :deep(.ProseMirror h3) { font-size: 1.1em; }
.writing :deep(.ProseMirror p) { margin: .4em 0; }
.writing :deep(.ProseMirror > :first-child) { margin-top: 0; }
.writing :deep(.ProseMirror :is(ul,ol)) { padding-left: 1.6em; }
.writing :deep(.ProseMirror blockquote) { border-left: 3px solid #a41e55; margin: .6em 0; padding-left: 12px; color: #4c6272; }
.writing :deep(.ProseMirror hr) { border: 0; border-top: 1px solid #b8cbd6; margin: 1em 0; }
.writing :deep(p.is-editor-empty:first-child::before) { content: attr(data-placeholder); color: #607789; pointer-events: none; float: left; height: 0; }
.footer { border-top: 1px solid #edf0f3; padding: 8px 13px; font-size: 12px; color: #526979; }
.count { margin-left: auto; font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: no-preference) {
  .tools button, .tiptap-wrapper { transition: background .15s, border-color .15s, box-shadow .15s; }
}
</style>

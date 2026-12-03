/** Shell-owned tray notice; this document displays the rows it was given and reports the pointer and clicks. */
const api = window.dshAlertsPopup
let view
let received = false

function render(state) {
  if (state === null) {
    view = undefined
    document.getElementById('rows').replaceChildren()
    return
  }
  if (view !== undefined && state.revision <= view.revision) return
  view = state
  document.documentElement.lang = state.locale
  document.getElementById('title').textContent = state.title
  document.getElementById('dismiss').textContent = state.dismissLabel
  const rows = state.rows.map(row => {
    const item = document.createElement('button')
    item.type = 'button'
    item.className = 'row'
    item.dataset.state = row.state
    const dot = document.createElement('span')
    dot.className = 'dot'
    const copy = document.createElement('span')
    copy.className = 'copy'
    const title = document.createElement('span')
    title.className = 'row-title'
    title.textContent = row.title
    const label = document.createElement('span')
    label.className = 'row-label'
    label.textContent = row.label
    copy.append(title, label)
    item.append(dot, copy)
    item.addEventListener('click', () => { void api.open(row.id).catch(() => {}) })
    return item
  })
  document.getElementById('rows').replaceChildren(...rows)
}

document.getElementById('dismiss').addEventListener('click', () => { void api.dismiss().catch(() => {}) })
document.body.addEventListener('mouseenter', () => { api.hover(true) })
document.body.addEventListener('mouseleave', () => { api.hover(false) })

// The window is as wide as the content, so a short title does not leave an empty frame.
const popup = document.getElementById('popup')
let reportedWidth = 0
const fit = new ResizeObserver(() => {
  const width = Math.ceil(popup.getBoundingClientRect().width)
  if (width === reportedWidth) return
  reportedWidth = width
  api.resize(width)
})
fit.observe(popup)

const unsubscribe = api.subscribe(state => { received = true; render(state) })
window.addEventListener('pagehide', unsubscribe, { once: true })
void api.status().then(state => { if (!received) render(state) })

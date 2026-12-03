/** Isolated bridge for the shell-owned tray alerts popup. */
import { contextBridge, ipcRenderer } from 'electron'
import { ALERTS_POPUP_IPC, ALERTS_POPUP_PAGE, type AlertsPopupApi, type AlertsPopupView } from './interaction-alerts-popup.ts'

const api: AlertsPopupApi = {
  status: () => ipcRenderer.invoke(ALERTS_POPUP_IPC.status) as Promise<AlertsPopupView | null>,
  open: id => ipcRenderer.invoke(ALERTS_POPUP_IPC.open, id) as Promise<void>,
  dismiss: () => ipcRenderer.invoke(ALERTS_POPUP_IPC.dismiss) as Promise<void>,
  hover: (inside) => { ipcRenderer.send(ALERTS_POPUP_IPC.hover, inside) },
  resize: (width) => { ipcRenderer.send(ALERTS_POPUP_IPC.resize, width) },
  subscribe(listener) {
    const receive = (_event: Electron.IpcRendererEvent, view: AlertsPopupView | null): void => { listener(view) }
    ipcRenderer.on(ALERTS_POPUP_IPC.changed, receive)
    return () => { ipcRenderer.removeListener(ALERTS_POPUP_IPC.changed, receive) }
  },
}
if (location.href === ALERTS_POPUP_PAGE) contextBridge.exposeInMainWorld('dshAlertsPopup', api)

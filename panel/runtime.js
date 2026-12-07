"use strict";

function createPanelRuntime({ chromeApi, fetchImpl }) {
  async function currentTab() {
    const windowInfo = await chromeApi.windows.getCurrent();
    const [tab] = await chromeApi.tabs.query({ active: true, windowId: windowInfo.id });
    return tab || null;
  }

  async function sendToBackground(payload) {
    return await chromeApi.runtime.sendMessage(payload);
  }

  async function sendForCurrentTab(payload) {
    const tab = await currentTab();
    return await sendToBackground({ ...payload, tabId: tab?.id });
  }

  async function requestAllSiteAccess() {
    return await chromeApi.permissions.request({ origins: ["<all_urls>"] });
  }

  async function reloadTab(tabId) {
    return await chromeApi.tabs.reload(tabId, { bypassCache: true });
  }

  async function getSectionPreferences() {
    return await chromeApi.storage?.local?.get?.("sectionsOpen");
  }

  async function setSectionPreferences(value) {
    return await chromeApi.storage?.local?.set?.({ sectionsOpen: value });
  }

  async function getPickerSectionState() {
    const stored = await chromeApi.storage?.local?.get?.("pickerSectionsOpen");
    return stored?.pickerSectionsOpen ?? null;
  }

  async function setPickerSectionState(value) {
    return await chromeApi.storage?.local?.set?.({ pickerSectionsOpen: value });
  }

  async function getVersion() {
    const version = chromeApi.runtime.getManifest?.().version;
    if (version)
      return version;
    const response = await fetchImpl("manifest.json");
    return response.ok ? (await response.json()).version || "" : "";
  }

  function onMessage(listener) {
    chromeApi.runtime.onMessage.addListener(listener);
  }

  function onTabActivated(listener) {
    chromeApi.tabs.onActivated.addListener(listener);
  }

  return Object.freeze({
    currentTab, sendToBackground, sendForCurrentTab, requestAllSiteAccess,
    reloadTab, getSectionPreferences, setSectionPreferences,
    getPickerSectionState, setPickerSectionState, getVersion,
    onMessage, onTabActivated
  });
}

import { mount } from 'svelte';
import '../ui/base.css';
import Setup from './Setup.svelte';

document.title = chrome.i18n.getMessage('setupTitle');
mount(Setup, { target: document.body });

// The maker of the plugin's names. It imports nothing of the plugin, so each file can use it without a cycle.

import { plugin } from "@earendil-works/pi-roam/v1";

export const todoPlugin = plugin("svx.todo");

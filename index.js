import { findByProps, findByName } from "@vendetta/metro";
import { before, after } from "@vendetta/patcher";
import { storage } from "@vendetta/plugin";
import { showToast } from "@vendetta/ui/toasts";
import { showInputAlert } from "@vendetta/ui/alerts";

// Storage key prefix for overridden messages
const STORAGE_KEY = "localEdits";

if (!storage[STORAGE_KEY]) storage[STORAGE_KEY] = {};

const patches = [];

export default {
  onLoad() {
    // Hook into the long-press message context menu
    const MessageContextMenu = findByName("MessageLongPressActionSheet", false);
    const MessageRecord = findByProps("createMessageRecord");

    if (!MessageContextMenu) {
      showToast("Local Editor: couldn't find context menu", findByProps("Icons")?.Icons?.Warning);
      return;
    }

    // Patch the context menu to inject "Edit locally" option
    patches.push(
      after("default", MessageContextMenu, (args, res) => {
        const message = args?.[0]?.message;
        if (!message) return res;

        const currentUserId = findByProps("getCurrentUser")?.getCurrentUser?.()?.id;
        if (message.author?.id !== currentUserId) return res;

        const buttons = res?.props?.children;
        if (!Array.isArray(buttons)) return res;

        const { React } = findByProps("React") ?? window;
        const { Text, TouchableOpacity } = findByProps("Text", "TouchableOpacity") ?? {};

        const editButton = React.createElement(
          TouchableOpacity,
          {
            style: { paddingVertical: 12, paddingHorizontal: 16 },
            onPress: () => {
              const existingEdit = storage[STORAGE_KEY][message.id] ?? message.content;
              showInputAlert({
                title: "Edit locally",
                placeholder: "Override message text...",
                initialValue: existingEdit,
                confirmText: "Save",
                onConfirm: (val) => {
                  storage[STORAGE_KEY][message.id] = val;
                  showToast("Message locally overridden!");
                },
                cancelText: "Cancel",
              });
            },
          },
          React.createElement(Text, { style: { color: "#00b0f4", fontSize: 16 } }, "✏️  Edit locally")
        );

        // Also add a "Clear local edit" button if an override exists
        const clearButton = storage[STORAGE_KEY][message.id]
          ? React.createElement(
              TouchableOpacity,
              {
                style: { paddingVertical: 12, paddingHorizontal: 16 },
                onPress: () => {
                  delete storage[STORAGE_KEY][message.id];
                  showToast("Local edit cleared.");
                },
              },
              React.createElement(Text, { style: { color: "#f04747", fontSize: 16 } }, "🗑️  Clear local edit")
            )
          : null;

        buttons.push(editButton);
        if (clearButton) buttons.push(clearButton);

        return res;
      })
    );

    // Patch message rendering to swap in local overrides
    const MessageContent = findByName("MessageContent", false) ?? findByProps("renderMessageContent");

    if (MessageContent) {
      patches.push(
        before("default", MessageContent, (args) => {
          const message = args?.[0]?.message;
          if (!message) return;
          const override = storage[STORAGE_KEY][message.id];
          if (override) {
            args[0] = {
              ...args[0],
              message: { ...message, content: override },
            };
          }
        })
      );
    }
  },

  onUnload() {
    patches.forEach((p) => p());
    patches.length = 0;
  },
};

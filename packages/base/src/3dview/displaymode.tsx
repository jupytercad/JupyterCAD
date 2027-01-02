import { DisplayMode, IJupyterCadModel } from '@jupytercad/schema';
import { caretDownIcon, MenuSvg, UseSignal } from '@jupyterlab/ui-components';
import { CommandRegistry } from '@lumino/commands';
import * as React from 'react';

import { DISPLAY_MODE_ICONS } from '../tools';

export async function setDisplayMode(
  model: IJupyterCadModel,
  displayMode: DisplayMode
): Promise<void> {
  model.jcadSettings.displayMode = displayMode;
  model.emitSettingChanged('displayMode');
  const settings = await model.getSettings();
  await settings?.set('displayMode', displayMode);
}

function openMenu(model: IJupyterCadModel, button: HTMLElement): void {
  const commands = new CommandRegistry();
  const menu = new MenuSvg({ commands });
  for (const mode of Object.keys(DISPLAY_MODE_ICONS) as DisplayMode[]) {
    commands.addCommand(mode, {
      label: mode,
      icon: DISPLAY_MODE_ICONS[mode],
      isToggled: () => model.jcadSettings.displayMode === mode,
      execute: () => setDisplayMode(model, mode)
    });
    menu.addItem({ command: mode });
  }
  menu.aboutToClose.connect(() => button.focus());
  const { right, bottom } = button.getBoundingClientRect();
  menu.open(right, bottom + 4, { horizontalAlignment: 'right' });
}

export function DisplayModePicker(props: {
  model: IJupyterCadModel;
}): JSX.Element {
  const { model } = props;
  return (
    <UseSignal signal={model.settingsChanged}>
      {() => {
        const { displayMode } = model.jcadSettings;
        const ModeIcon = DISPLAY_MODE_ICONS[displayMode].react;
        return (
          <button
            className="jcad-DisplayMode"
            title="Display Mode"
            aria-haspopup="menu"
            // Otherwise a notebook scrolls to the cell and the click is lost
            onMouseDown={e => e.stopPropagation()}
            onClick={e => openMenu(model, e.currentTarget)}
          >
            <ModeIcon tag="span" width="16px" />
            {displayMode}
            <caretDownIcon.react tag="span" width="14px" />
          </button>
        );
      }}
    </UseSignal>
  );
}

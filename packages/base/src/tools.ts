import { DisplayMode } from '@jupytercad/schema';
import { URLExt } from '@jupyterlab/coreutils';
import { ServerConnection } from '@jupyterlab/services';
import { LabIcon } from '@jupyterlab/ui-components';
import * as d3Color from 'd3-color';

import logoStr from '../style/icon/logo.svg';
import stlStr from '../style/icon/stl.svg';
import stpStr from '../style/icon/stp.svg';
import axesIconStr from '../style/icon/axes.svg';
import transformIconStr from '../style/icon/transform.svg';
import boxIconStr from '../style/icon/box.svg';
import coneIconStr from '../style/icon/cone.svg';
import cutIconStr from '../style/icon/cut.svg';
import cylinderIconStr from '../style/icon/cylinder.svg';
import extrusionIconStr from '../style/icon/extrusion.svg';
import intersectionIconStr from '../style/icon/intersection.svg';
import explodedIconStr from '../style/icon/exploded.svg';
import minimizeIconStr from '../style/icon/minimize.svg';
import sphereIconStr from '../style/icon/sphere.svg';
import torusIconStr from '../style/icon/torus.svg';
import turntableIconStr from '../style/icon/turntable.svg';
import unionIconStr from '../style/icon/union.svg';
import clippingIconStr from '../style/icon/clipPlane.svg';
import chamferIconStr from '../style/icon/chamfer.svg';
import filletIconStr from '../style/icon/fillet.svg';
import wireframeIconStr from '../style/icon/wireframe.svg';
import shadedIconStr from '../style/icon/shaded.svg';
import shadedEdgesIconStr from '../style/icon/shaded-edges.svg';
import xrayIconStr from '../style/icon/xray.svg';
import chevronRightStr from '../style/icon/chevron-right.svg';
import pencilSolidStr from '../style/icon/pencil-solid.svg';
import videoSolidStr from '../style/icon/video-solid.svg';
import terminalToolbarStr from '../style/icon/terminal-toolbar.svg';

import visibilitySvg from '../style/icon/visibility.svg';
import visibilityOffSvg from '../style/icon/visibilityOff.svg';

export const visibilityIcon = new LabIcon({
  name: 'jupytercad:visibilityIcon',
  svgstr: visibilitySvg
});

export const visibilityOffIcon = new LabIcon({
  name: 'jupytercad:visibilityOffIcon',
  svgstr: visibilityOffSvg
});

export const logoIcon = new LabIcon({
  name: 'jupytercad:logo',
  svgstr: logoStr
});

export const stlIcon = new LabIcon({
  name: 'jupytercad:stl',
  svgstr: stlStr
});

export const stpIcon = new LabIcon({
  name: 'jupytercad:stp',
  svgstr: stpStr
});

export const minimizeIcon = new LabIcon({
  name: 'jupytercad:minimize-icon',
  svgstr: minimizeIconStr
});

export const boxIcon = new LabIcon({
  name: 'jupytercad:box-icon',
  svgstr: boxIconStr
});

export const coneIcon = new LabIcon({
  name: 'jupytercad:cone-icon',
  svgstr: coneIconStr
});

export const sphereIcon = new LabIcon({
  name: 'jupytercad:sphere-icon',
  svgstr: sphereIconStr
});

export const cylinderIcon = new LabIcon({
  name: 'jupytercad:cylinder-icon',
  svgstr: cylinderIconStr
});

export const torusIcon = new LabIcon({
  name: 'jupytercad:torus-icon',
  svgstr: torusIconStr
});

export const turntableIcon = new LabIcon({
  name: 'jupytercad:turntable-icon',
  svgstr: turntableIconStr
});

export const cutIcon = new LabIcon({
  name: 'jupytercad:cut-icon',
  svgstr: cutIconStr
});

export const unionIcon = new LabIcon({
  name: 'jupytercad:union-icon',
  svgstr: unionIconStr
});

export const intersectionIcon = new LabIcon({
  name: 'jupytercad:intersection-icon',
  svgstr: intersectionIconStr
});

export const extrusionIcon = new LabIcon({
  name: 'jupytercad:extrusion-icon',
  svgstr: extrusionIconStr
});

export const axesIcon = new LabIcon({
  name: 'jupytercad:axes-icon',
  svgstr: axesIconStr
});

export const transformIcon = new LabIcon({
  name: 'jupytercad:transform-icon',
  svgstr: transformIconStr
});

export const explodedViewIcon = new LabIcon({
  name: 'jupytercad:explodedView-icon',
  svgstr: explodedIconStr
});

export const clippingIcon = new LabIcon({
  name: 'jupytercad:clipping-icon',
  svgstr: clippingIconStr
});

export const chamferIcon = new LabIcon({
  name: 'jupytercad:chamfer-icon',
  svgstr: chamferIconStr
});

export const filletIcon = new LabIcon({
  name: 'jupytercad:fillet-icon',
  svgstr: filletIconStr
});

export const wireframeIcon = new LabIcon({
  name: 'jupytercad:wireframe-icon',
  svgstr: wireframeIconStr
});

export const shadedIcon = new LabIcon({
  name: 'jupytercad:shaded-icon',
  svgstr: shadedIconStr
});

export const shadedEdgesIcon = new LabIcon({
  name: 'jupytercad:shaded-edges-icon',
  svgstr: shadedEdgesIconStr
});

export const xrayIcon = new LabIcon({
  name: 'jupytercad:xray-icon',
  svgstr: xrayIconStr
});

export const DISPLAY_MODE_ICONS: { [key in DisplayMode]: LabIcon } = {
  'Shaded with edges': shadedEdgesIcon,
  Shaded: shadedIcon,
  'X-Ray': xrayIcon,
  Wireframe: wireframeIcon
};

export const chevronRightIcon = new LabIcon({
  name: 'jupytercad:chevron-right-icon',
  svgstr: chevronRightStr
});

export const pencilSolidIcon = new LabIcon({
  name: 'jupytercad:pencil-solid-icon',
  svgstr: pencilSolidStr
});

export const videoSolidIcon = new LabIcon({
  name: 'jupytercad:video-solid-icon',
  svgstr: videoSolidStr
});

export const terminalToolbarIcon = new LabIcon({
  name: 'jupytercad:terminal-toolbar-icon',
  svgstr: terminalToolbarStr
});

export const debounce = (
  func: CallableFunction,
  timeout = 100
): CallableFunction => {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      func(...args);
    }, timeout);
  };
};

export function throttle<T extends (...args: any[]) => void>(
  callback: T,
  delay = 100
): T {
  let last: number;
  let timer: any;
  return function (...args: any[]) {
    const now = +new Date();
    if (last && now < last + delay) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        last = now;
        callback(...args);
      }, delay);
    } else {
      last = now;
      callback(...args);
    }
  } as T;
}

export function itemFromName<T extends { name: string }>(
  name: string,
  arr: T[]
): T | undefined {
  for (const it of arr) {
    if (it.name === name) {
      return it;
    }
  }
  return undefined;
}

export function focusInputField(
  filePath?: string,
  fieldId?: string | null,
  value?: any,
  color?: string,
  lastSelectedPropFieldId?: string
): string | undefined {
  const propsToRemove = ['border-color', 'box-shadow'];
  let newSelected: string | undefined;
  if (!fieldId) {
    if (lastSelectedPropFieldId) {
      removeStyleFromProperty(filePath, lastSelectedPropFieldId, propsToRemove);
      if (value) {
        const el = getElementFromProperty(filePath, lastSelectedPropFieldId);
        if (el?.tagName?.toLowerCase() === 'input') {
          (el as HTMLInputElement).value = value;
        }
      }
      newSelected = undefined;
    }
  } else {
    if (fieldId !== lastSelectedPropFieldId) {
      removeStyleFromProperty(filePath, lastSelectedPropFieldId, propsToRemove);

      const el = getElementFromProperty(filePath, fieldId);
      if (el) {
        el.style.borderColor = color ?? 'red';
        el.style.boxShadow = `inset 0 0 4px ${color ?? 'red'}`;
      }
      newSelected = fieldId;
    }
  }
  return newSelected;
}

export function getElementFromProperty(
  filePath?: string | null,
  prop?: string | null
): HTMLElement | undefined | null {
  if (!filePath || !prop) {
    return;
  }
  const parent = document.querySelector(`[data-path="${filePath}"]`);

  if (parent) {
    const el = parent.querySelector(`[id$=${prop}]`);
    return el as HTMLElement;
  }
}

export function removeStyleFromProperty(
  filePath: string | null | undefined,
  prop: string | null | undefined,
  properties: string[]
): void {
  if (!filePath || !prop || properties.length === 0) {
    return;
  }
  const el = getElementFromProperty(filePath, prop);
  if (el) {
    properties.forEach(prop => el.style.removeProperty(prop));
  }
}

export function nearest(n: number, tol: number): number {
  const round = Math.round(n);
  if (Math.abs(round - n) < tol) {
    return round;
  } else {
    return n;
  }
}

export function getCSSVariableColor(name: string): string {
  const color =
    window.getComputedStyle(document.body).getPropertyValue(name) || '#ffffff';

  return d3Color.rgb(color).formatHex();
}

/**
 * Call the API extension
 *
 * @param endPoint API REST end point for the extension
 * @param init Initial values for the request
 * @returns The response body interpreted as JSON
 */
export async function requestAPI<T>(
  endPoint = '',
  init: RequestInit = {}
): Promise<T> {
  // Make request to Jupyter API
  const settings = ServerConnection.makeSettings();
  const requestUrl = URLExt.join(settings.baseUrl, endPoint);

  let response: Response;
  try {
    response = await ServerConnection.makeRequest(requestUrl, init, settings);
  } catch (error) {
    throw new ServerConnection.NetworkError(error as any);
  }

  let data: any = await response.text();

  if (data.length > 0) {
    try {
      data = JSON.parse(data);
    } catch (error) {
      console.log('Not a JSON response body.', response);
    }
  }

  if (!response.ok) {
    throw new ServerConnection.ResponseError(response, data.message || data);
  }

  return data;
}

export const isJupyterLite = () => {
  return document.querySelectorAll('[data-jupyter-lite-root]')[0] !== undefined;
};

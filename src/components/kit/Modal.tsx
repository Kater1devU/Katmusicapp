// React Native's Modal, plus a note of which windows are up (components/touchWatch.ts). Use this one everywhere: an
// invisible window left on the screen takes every touch, and the log must be able to name it.
import React, { useEffect } from 'react';
import { Modal as RNModal, type ModalProps } from 'react-native';
import { windowUp } from '../touchWatch';
import { ScreenSizeProvider } from '../ScreenSize';
import { desktop } from '../../desktop/bridge';

export function Modal({ name, ...p }: ModalProps & { name: string }) {
  const visible = p.visible !== false;
  useEffect(() => (visible ? windowUp(name) : undefined), [visible, name]);
  // a computer: the sheet lies over the whole window, not over the page's column it was opened from
  return desktop ? <RNModal {...p}><ScreenSizeProvider>{p.children}</ScreenSizeProvider></RNModal> : <RNModal {...p} />;
}

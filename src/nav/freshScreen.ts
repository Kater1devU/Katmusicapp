// Android can throw the app's screen away and build it anew while the JavaScript side lives on, because the music service
// keeps the process alive: that is what connecting or disconnecting Bluetooth headphones did (26/12). Everything React
// holds starts afresh then, but values kept at the top of a module stay as they were. The player had been open, so
// "the player is on screen" stayed true for ever: the bottom bar was drawn but took no taps, until the process was gone.
// Called once each time the app's tree is built, before anything in it renders.
import { resetDrawer } from '../components/AccountDrawer';
import { closeAudioMode } from '../components/AudioModeSheet';
import { resetDock } from '../components/dockCollapse';
import { setPlayerStage } from '../components/playerStage';
import { fireDoor, fireSolo, playerProgress, playerShotHide } from '../components/PlayerTransition';
import { closeWrap } from '../screens/WrapScreen';
import { setSliding } from './motion';

export function freshScreen() {
  setPlayerStage({ up: false, ambientOff: false });
  setSliding('tab', false);
  setSliding('page', false);
  closeAudioMode();
  closeWrap();
  resetDrawer();
  resetDock();
  playerProgress.set(0);
  playerShotHide.set(0);
  fireDoor.set(0);
  fireSolo.set(1);
  return true;
}

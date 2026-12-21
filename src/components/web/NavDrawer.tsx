import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { IconButton } from '@/components/ui/IconButton';
import { makeStyles, useTheme } from '@/theme';
import { useFocusTrap, useScrollLock } from './focus';
import { EASE_EXIT, EASE_STANDARD } from './motion';

export interface NavDrawerProps {
  open: boolean;
  onClose: () => void;
  /** The navigation inside (the same SideNav as wider screens). */
  children: ReactNode;
}

/**
 * The phone-width menu (guide 1, Web: "below bp-medium, a compact top bar with
 * a menu button and the same destinations in a drawer"). It slides in from the
 * start edge over the scrim in duration-base, traps focus, closes on Escape,
 * on the scrim and on the close button, and gives focus back to the menu
 * button. Under reduced motion it appears and goes at once.
 */
export function NavDrawer({ open, onClose, children }: NavDrawerProps) {
  const styles = useStyles();
  const theme = useTheme();
  const panel = useRef<View>(null);
  // Mounted through the closing slide; `shown` drives the transition one frame after mount
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const instant = theme.reduceMotion;
  const ms = theme.duration.base;

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(raf);
    }
    setShown(false);
    if (instant) {
      setMounted(false);
      return undefined;
    }
    const timer = setTimeout(() => setMounted(false), ms);
    return () => clearTimeout(timer);
  }, [open, instant, ms]);

  useFocusTrap(panel, open && mounted, onClose);
  useScrollLock(open);

  if (!mounted) return null;
  const motion = (enter: boolean): ViewStyle =>
    instant
      ? {}
      : ({
          transitionDuration: `${ms}ms`,
          transitionTimingFunction: enter ? EASE_STANDARD : EASE_EXIT,
        } as unknown as ViewStyle);

  return (
    <View style={styles.layer}>
      <Pressable
        accessibilityLabel="Close menu"
        aria-hidden
        tabIndex={-1}
        onPress={onClose}
        style={[styles.scrim, motion(shown), { opacity: shown ? 1 : 0 }, styles.scrimTransition]}
      />
      <View
        ref={panel}
        role="dialog"
        aria-modal
        aria-label="Menu"
        tabIndex={-1}
        style={[styles.panel, motion(shown), styles.panelTransition, { transform: [{ translateX: shown ? 0 : -theme.layout.sidebarWidth - 16 }] }]}
      >
        <View style={styles.close}>
          <IconButton icon="close" label="Close menu" onPress={onClose} />
        </View>
        {children}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 50 } as ViewStyle,
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: t.colors.scrim },
  scrimTransition: { transitionProperty: 'opacity' } as unknown as ViewStyle,
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: t.layout.sidebarWidth,
    maxWidth: '85%',
    backgroundColor: t.colors.canvas,
    borderRightWidth: 1,
    borderRightColor: t.colors.line,
    // It floats over the page, so it takes the overlay shadow (README, Elevation)
    boxShadow: t.shadows.overlay,
  } as ViewStyle,
  panelTransition: { transitionProperty: 'transform' } as unknown as ViewStyle,
  close: { position: 'absolute', top: t.space[3], right: t.space[2], zIndex: 1 },
}));

"""Why another day is hard to get to by hand, on the app as it is: where the finger has to get to, and what Android's own back swipe takes."""
exec(open('lab/android_six.py').read().split('def hands():')[0])
D = 2.625
shell('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural'); time.sleep(4)
print('nav', shell('settings get secure navigation_mode').strip(), shell('cmd overlay list | grep navbar').replace('\n', ' '), flush=True)
def here(): return APP in shell("dumpsys window | grep -E 'mCurrentFocus'")
def excluded(): print('excluded', ' '.join(shell("dumpsys window | grep -iE 'exclusion|GestureInset|mSystemGestures'").split())[:900], flush=True)
def day(): w = words(); return 'yesterday' if 'Yesterday' in w else 'today' if 'Your day' in w else 'another' if here() else 'gone'
def home():
    global L, y, R
    L, y, R = open_()
def reach():
    """Slid from the middle to so far from the glass's edge, and let go at once or after a moment."""
    for rest in (0, .15, .35):
        got = []
        for e in (2, 5, 8, 11, 14, 18, 24, 30):
            H.down(540, y); H.move((540, y), (e * D, y), 16, 14); time.sleep(rest); H.up(); time.sleep(1.1); d = day(); got.append(f'{e}:{d}')
            if d != 'today': home()
        print(f'rest {rest}s, let go at so many dp from the edge ->', ' '.join(got), flush=True)
def swipes(name, at_y, right=False):
    """A swipe that begins so many dp from the edge and goes inwards."""
    got = []
    for s in (1, 6, 12, 18, 21, 25, 32):
        x = 1080 - s * D if right else s * D; to = x - 200 * D if right else x + 200 * D
        H.down(x, at_y); H.move((x, at_y), (to, at_y), 14, 12); H.up(); time.sleep(1.3); ok = here(); got.append(f'{s}:{"stays" if ok else "CLOSED"}')
        if not ok or day() != 'today' or 'Close' in words(): home()
    print(f'{name}, begun so many dp from the edge ->', ' '.join(got), flush=True)
def why():
    still(True); home(); print('bar', L, y, R, 'of 1080', flush=True); excluded()
    swipes('left, over the list', 1500); swipes('left, on the bar', y); swipes('right, on the bar', y, True); reach(); excluded()
section(why); Path('shots/results.txt').write_text('\n'.join(results) + '\n')

import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { ThemeProvider } from '@/theme';
import { OTPInput } from '../OTPInput';

it('has a field that screen readers and a finger can find, though nobody sees it', async () => {
  const onChange = jest.fn();
  await render(
    <ThemeProvider>
      <OTPInput value="" onChange={onChange} />
    </ThemeProvider>
  );
  const field = screen.getByLabelText('Verification code');
  // iOS passes over anything under 0.01, for touches as for VoiceOver, and TalkBack over 0
  const { opacity } = StyleSheet.flatten(field.props.style) as { opacity: number };
  expect(opacity).toBeGreaterThan(0.01);
  expect(opacity).toBeLessThan(0.05);
  await fireEvent.changeText(field, '12 34');
  expect(onChange).toHaveBeenCalledWith('1234');
});

Added to the end of every release by .github/workflows/release.yml.
<!-- downloads -->

## Which file to download

| Computer | File |
| --- | --- |
| Windows 10 or 11 | `windows-x64.zip`. Extract it, then run `HFchat.exe`. If Windows warns about it, choose More info, then Run anyway. |
| Mac with an Apple chip (M1 or newer) | `mac-apple-silicon.zip` |
| Mac with an Intel processor | `mac-intel.zip` |
| Ubuntu, Debian, Mint | `linux-x64.deb`. Install it with `sudo apt install ./` and the file's name. |
| Other Linux | `linux-x64.tar.gz`. Extract it, then run `HFchat`. |

**On a Mac**, move HFchat to Applications and open it. macOS blocks it the first time, because the app isn't registered with Apple. Go to System Settings > Privacy & Security, scroll down and choose **Open Anyway**. Then allow the microphone: that is how macOS describes sound from your radio.

**On Linux**, your account needs to be in the `dialout` group to reach the radio's serial port: `sudo usermod -aG dialout $USER`, then sign out and in.

Before sending from a new computer, connect a dummy load and use **Send test** in Setup > Transmit.

HFchat is free software (GPL-3.0-or-later). Its source is in **Source code** below; `source-hamlib` is the source of the radio control program inside it. You don't need either to use HFchat.

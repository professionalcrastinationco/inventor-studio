# Hardware Test Checklist

A checklist for trying Inventor Studio with a real board. You don't need to know
electronics: follow the steps on the site, and tick each box when it does what
it says.

## What Has and Hasn't Been Tested

- **Tested:** the whole app has been tested with a pretend board (software that
  acts like an ESP32). The MicroPython error messages and the way files are
  written to the board were checked against real MicroPython v1.29.0 (the
  computer version, not an ESP32).
- **Not tested yet:** nothing has run on a real ESP32. The 12 projects' code
  and wiring were written by AI and may have mistakes. This checklist is how we
  find them.

If something fails, write down the project number, what you did and what you
saw (a photo of the screen helps), and keep going with the next item.

Use Chrome or Edge on a laptop or desktop, and the USB-C cable from the kit.

## Part 1: Set Up a Fresh Kit ESP32

- [ ] Open https://grey.justonedone.com, go to **Start Here**, step 3.
- [ ] Plug the board in. Click **Set Up My Board** and pick the entry that
      mentions **CP2102** in Chrome's list.
- [ ] The progress bar fills and it says **Your board is ready!**
- [ ] If it couldn't connect, it said "Hold the BOOT button on the board and
      try again." Holding BOOT while clicking worked: yes / no / didn't need it
- [ ] Click **Connect**. The status chip turns green and says **Connected**.

## Part 2: The 12 Projects

For each project: unplug the USB cable, wire it using the Build tab, plug it
back in, click **Connect** if needed, open the Code tab, click **Upload**, and
check that it says **Uploaded!** and does what "What should happen" says.

- [ ] **Project 1: Hello, Blink!** The LED blinks once a second, and the
      Output box says "Hello from my ESP32!"
- [ ] **Project 2: Traffic Light.** Green stays on until you press the button.
      Then yellow for 2 seconds, red for 5, and back to green.
- [ ] **Project 3: Birthday Song Machine.** Press the button and the buzzer
      plays "Happy Birthday."
- [ ] **Project 4: Automatic Night Light.** Cover the sensor with your hand
      and the LED turns on. Uncover it and the LED turns off.
- [ ] **Project 5: Rainbow Mood Light.** Turning the knob slides the color:
      red, green, blue, red.
- [ ] **Project 6: Reaction Race.** After a secret wait, GO lights up and
      beeps. The winner's light turns on and the Output box shows the time.
- [ ] **Project 7: Pocket Weather Station.** The screen shows temperature and
      humidity, updating every 2 seconds. Breathe on the sensor and watch
      humidity jump!
- [ ] **Project 8: Bat Sonar Parking Sensor.** Move your hand toward the
      sensor. Under 50 cm it beeps, and the closer you get, the faster it beeps.
- [ ] **Project 9: Joystick Robot Arm.** Push the stick left and right and the
      arm follows. Click the stick down and it waves.
- [ ] **Project 10: Room Guard Alarm.** After a 60-second warm-up, wave your
      hand: the LED flashes and the buzzer beeps.
- [ ] **Project 11: TV Remote Light Show.** Step 1: press each remote button
      and write down the code the Output box shows. Step 2: put YOUR codes in
      the program, click **Upload** again, then press 1, 2, 3, 4 or 0.
- [ ] **Project 12: Wi-Fi Control Panel.** Join the Wi-Fi "Inventor-ESP32"
      (password: makeitglow), open http://192.168.4.1 and tap ON and OFF.

## Part 3: Things the Automated Tests Couldn't Check

Circle yes or no. Add a note if anything looked odd.

**Connecting**

- [ ] With a project already uploaded and running, clicking **Connect**
      restarts that program on the board (the LED or buzzer starts over):
      yes / no
- [ ] Close the tab, open the site again later, click **Connect**: it connects
      with one click, without Chrome's device list: yes / no
- [ ] While connected, unplug the USB cable: the chip goes grey and says
      "Board unplugged. Plug it back in and click Connect.": yes / no
- [ ] Open the site in two tabs. Connect in the first, then click **Connect**
      in the second: it says "Another tab is using the board. Close it, then
      click Connect.": yes / no
- [ ] When you click **Connect**, the status chip shows the chip name. Write
      down the exact text: ______________________ Is it the right board
      (for the kit, plain ESP32)? yes / no

**Set Up My Board**

- [ ] Set Up on the kit board (CP2102) worked at the fast speed (460800)
      without falling back. (You can't see the speed; if it worked first time
      without holding BOOT, tick yes.) yes / no
- [ ] If the first try failed, the second try (it falls back to a slower speed
      by itself) still finished cleanly: yes / no / didn't happen

**Upload and Stop**

- [ ] Upload while another program is running works (it stops the old one
      first): yes / no
- [ ] Upload while Project 11 (remote listener) is running works: yes / no
- [ ] Upload while a program is printing very fast works (for example Project
      4's level-up with a short sleep, or any loop that prints with no sleep):
      yes / no
- [ ] After **Stop**, the Output box says "Stopped.": yes / no
- [ ] After **Stop**, does a buzzer or a dimmed LED (PWM) keep going?
      yes (it keeps going) / no (it stops)
- [ ] After **Stop** in Project 11, does the Output box keep printing remote
      codes? yes (keeps printing) / no
- [ ] Unplug the cable in the middle of an Upload, plug it back in, click
      **Connect**, then **Upload** again: it recovers and works: yes / no

**Error Messages and Helper Files**

- [ ] Project 7 with the DHT11 sensor unplugged: a banner says "A part isn't
      answering. Check its wires, one at a time.": yes / no
      (Expected: probably no banner. Project 7's code catches this error itself
      and writes "Sensor?" on the screen instead. Write down which you saw.)
- [ ] Project 7 with the OLED screen unplugged: the same banner shows: yes / no
- [ ] Project 7 on a freshly set-up board: the screen helper file
      (`ssd1306.py`) was copied by itself and the project ran: yes / no
- [ ] Project 11 on a freshly set-up board: the remote helper files
      (`ir_rx`) were copied by itself and pressing remote buttons prints
      codes: yes / no

**Everything Else**

- [ ] After uploading a project, unplug the USB cable and power the board from
      a battery pack or USB power bank: the project still runs (it was saved as
      `main.py`): yes / no
- [ ] Project 12's Wi-Fi page opens on a phone: yes / no
- [ ] Open the site once, then turn the computer's Wi-Fi off and reload the
      page: the site still works (projects, maps, code): yes / no

## Part 4: Spot-Check One Other Board (S3, C3 or C6)

Only if you have one of these boards. Which one: ______________

- [ ] **Set Up My Board** works out which chip it is and installs the right
      MicroPython by itself (it does not ask): yes / no
- [ ] After setup, boards with a built-in USB port (no CP2102 chip) may need
      **Connect** clicked again. Did it connect after that? yes / no
- [ ] The status chip shows the chip name (for example "Connected · ESP32-C3"):
      yes / no
- [ ] The Build tab and wire steps now show GPIO numbers (for example
      "GPIO 3") instead of D13-style labels: yes / no
- [ ] Wire and upload one project (Project 1 is easiest). It works: yes / no

# Project 3: Birthday Song Machine
from machine import Pin, PWM
import time

buzzer = PWM(Pin(15))   # passive buzzer (+) leg
buzzer.duty_u16(0)      # start quiet
button = Pin(11, Pin.IN, Pin.PULL_UP)

# Notes in Hz (vibrations per second)
G4, A4, B4, C5 = 392, 440, 494, 523
D5, E5, F5, G5 = 587, 659, 698, 784

melody = [G4, G4, A4, G4, C5, B4,       # line 1
          G4, G4, A4, G4, D5, C5,       # line 2
          G4, G4, G5, E5, C5, B4, A4,   # line 3
          F5, F5, E5, C5, D5, C5]       # line 4
beats = [3, 1, 4, 4, 4, 8,              # 4 = one beat
         3, 1, 4, 4, 4, 8,
         3, 1, 4, 4, 4, 4, 8,
         3, 1, 4, 4, 4, 8]
def play(note, ms):
    buzzer.freq(note)          # pick the pitch
    buzzer.duty_u16(32768)     # sound ON
    time.sleep_ms(ms - 20)
    buzzer.duty_u16(0)         # sound OFF
    time.sleep_ms(20)          # tiny gap between notes

while True:
    if button.value() == 0:    # pressed!
        for note, beat in zip(melody, beats):
            play(note, beat * 125)

# Project 8: Bat Sonar Parking Sensor
from machine import Pin, time_pulse_us
import time

trig = Pin(5, Pin.OUT)
echo = Pin(18, Pin.IN)
buzzer = Pin(15, Pin.OUT)

def read_cm():
    trig.off()
    time.sleep_us(2)
    trig.on()                         # send a ping...
    time.sleep_us(10)
    trig.off()
    us = time_pulse_us(echo, 1, 30000)  # ...echo
    if us < 0:
        return 999                    # no echo heard
    return us * 0.0343 / 2            # there AND back
while True:
    cm = read_cm()
    print(round(cm), "cm")
    if cm < 50:                       # close? beep!
        buzzer.on()
        time.sleep_ms(40)
        buzzer.off()
        time.sleep_ms(int(cm * 8))    # closer = faster
    else:
        time.sleep_ms(200)

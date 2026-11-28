# Project 4: Automatic Night Light
from machine import Pin, ADC
import time

sensor = ADC(Pin(34))        # light sensor + 10k resistor
sensor.atten(ADC.ATTN_11DB)  # read the full 0 to 3.3 volts
led = Pin(13, Pin.OUT)
dark_level = 1500            # change this for your room!

while True:
    light = sensor.read()    # 0 = dark, 4095 = bright
    print(light)
    if light < dark_level:
        led.on()             # dark: light ON
    else:
        led.off()            # bright: light OFF
    time.sleep(0.2)

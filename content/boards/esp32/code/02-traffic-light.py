# Project 2: Traffic Light + Walk Button
from machine import Pin
import time

red = Pin(13, Pin.OUT)
yellow = Pin(14, Pin.OUT)
green = Pin(27, Pin.OUT)
button = Pin(26, Pin.IN, Pin.PULL_UP)  # 0 = pressed

def show_light(light):  # turn on ONE light only
    red.off()
    yellow.off()
    green.off()
    light.on()
while True:
    show_light(green)          # cars go
    while button.value() == 1:
        time.sleep_ms(10)      # wait for a walker
    time.sleep(1)
    show_light(yellow)
    time.sleep(2)              # slow down...
    show_light(red)
    time.sleep(5)              # walker crosses!

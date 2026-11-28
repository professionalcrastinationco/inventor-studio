# Project 11: TV Remote Light Show
from machine import Pin, PWM
from ir_rx.nec import NEC_8   # the app adds this file
import time

red = PWM(Pin(15))
green = PWM(Pin(16))
blue = PWM(Pin(17))

def set_color(r, g, b):       # each one 0 to 255
    red.duty_u16(r * 257)
    green.duty_u16(g * 257)
    blue.duty_u16(b * 257)
def got_button(key, addr, ctrl):  # on every press
    if key < 0:
        return                # held down, or noise
    print("Code:", hex(key))  # write these down!
    # Put in YOUR codes (0xc is the same as 0x0C):
    if key == 0x0C: set_color(255, 0, 0)   # 1 red
    if key == 0x18: set_color(0, 255, 0)   # 2 green
    if key == 0x5E: set_color(0, 0, 255)   # 3 blue
    if key == 0x08: set_color(255, 90, 0)  # 4 orange
    if key == 0x16: set_color(0, 0, 0)     # 0 off

remote = NEC_8(Pin(14, Pin.IN), got_button)
print("Press remote buttons!")
while True:
    time.sleep(1)   # the listener works by itself

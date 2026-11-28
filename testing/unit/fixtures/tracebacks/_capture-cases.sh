set -u
mkdir -p /w && cd /w
run() { name="$1"; echo "=====CASE $name====="; printf '%s' "$2" > main.py; micropython main.py 2>&1; echo "=====EXIT $?====="; }
run indent_unexpected 'import time
print("hi")
    print("oops")
'
run indent_unindent 'def f():
        x = 1
    y = 2
f()
'
run indent_expected 'if True:
print("no indent")
'
run syntax_paren 'from machine import Pin
led = Pin(13, Pin.OUT
led.on()
'
run syntax_colon 'x = 3
if x > 2
    print("big")
'
run syntax_quote 'print("hello)
'
run name_error 'led = 1
print("start")
Led.on()
'
run name_error_in_func 'def blink():
    leds.value(1)
blink()
'
run import_ssd1306 'import ssd1306
'
run import_from_ir_rx 'from ir_rx.nec import NEC_8
'
run import_ir_rx 'import ir_rx
'
run import_from_name 'from time import sleepy
'
run oserror_19 'import errno
print("go")
raise OSError(errno.ENODEV)
'
run oserror_110 'import errno
raise OSError(errno.ETIMEDOUT)
'
run oserror_116_plain 'raise OSError(116)
'
mkdir -p lib
printf 'def show(x):\n    return x.nope\n' > helperx.py
run error_in_other_module 'import helperx
def go():
    helperx.show(5)
go()
'
echo "=====CASE keyboard_interrupt====="
printf 'import time\nprint("running")\nwhile True:\n    time.sleep(0.1)\n' > main.py
timeout -s INT 1 micropython main.py 2>&1; echo "=====EXIT $?====="

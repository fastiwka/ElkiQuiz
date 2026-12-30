"""Окно ведущего для server.cjs. Все сетевые соединения обслуживает Node.js."""
import json
import os
from pathlib import Path
from queue import Empty, Queue
import shutil
import subprocess
from threading import Thread
from time import strftime
import tkinter as tk
from tkinter import ttk
import webbrowser

ROOT = Path(__file__).resolve().parent
CREATE_FLAGS = getattr(subprocess, "CREATE_NO_WINDOW", 0)


NIGHT = "#061442"
BLUE = "#153370"
ICE = "#c4dbff"
GOLD = "#ffda66"
MINT = "#57edc4"
FONT = "Segoe UI" if os.name == "nt" else "Helvetica Neue"
QR_SIZE = 232
OFFLINE = "Подключите компьютер и телефоны к одной сети Wi-Fi."


class ServerWindow:
    def __init__(self, root):
        self.root = root
        self.process = None
        self.events = Queue()
        self.host = None
        root.title("Ёлки-квиз · Сервер")
        root.configure(bg=NIGHT)
        root.protocol("WM_DELETE_WINDOW", self.close)
        root.resizable(False, True)
        style = ttk.Style(root)
        style.theme_use("clam")
        style.configure("Quiz.TCombobox", fieldbackground=BLUE, background=BLUE, foreground="white",
                        arrowcolor=GOLD, bordercolor="#527ec3", padding=6, font=(FONT, 11))
        style.map("Quiz.TCombobox", fieldbackground=[("disabled", NIGHT)], foreground=[("disabled", ICE)])

        header = tk.Canvas(root, height=116, bg=NIGHT, highlightthickness=0)
        header.pack(fill="x")
        header.bind("<Configure>", self.draw_header)
        try:
            self.logo = tk.PhotoImage(file=ROOT / "assets" / "server-logo.png").subsample(2)
        except tk.TclError:
            self.logo = None

        panel = tk.Frame(root, bg=NIGHT, padx=22, pady=14)
        panel.pack(fill="both", expand=True)
        controls = tk.Frame(panel, bg=NIGHT)
        controls.pack(fill="x", pady=(0, 14))
        self.start_button = self.button(controls, "Запустить", self.start, True)
        self.stop_button = self.button(controls, "Остановить", self.stop)
        self.open_button = self.button(controls, "Открыть игру", self.open_game, True)
        self.stop_button.config(state="disabled")
        self.open_button.config(state="disabled")
        self.ip = ttk.Combobox(controls, style="Quiz.TCombobox", width=15, values=["Авто"],
                               font=(FONT, 11), state="readonly")
        self.ip.set(os.environ.get("QUIZ_IP", "Авто"))
        self.ip.pack(side="right")
        self.label(controls, "IP", 11, ICE).pack(side="right", padx=(14, 6))

        info = tk.Frame(panel, bg=BLUE, padx=16, pady=16, highlightthickness=1,
                        highlightbackground="#416bb6")
        info.pack(fill="x")
        self.qr = tk.Canvas(info, width=QR_SIZE, height=QR_SIZE, highlightthickness=0, bg="#0c245d")
        self.qr.pack(side="left", padx=(0, 20))
        self.clear_qr()
        detail = tk.Frame(info, bg=BLUE)
        detail.pack(side="left", fill="both", expand=True)
        self.label(detail, "Подключение телефонов", 16, GOLD, True).pack(anchor="w")
        self.address = self.label(detail, OFFLINE, 12, "white")
        self.address.pack(anchor="w", pady=(8, 4))
        self.copy_button = self.button(detail, "Скопировать ссылку", self.copy_link, side="top")
        self.copy_button.config(state="disabled")
        self.players = self.label(detail, "Телефоны · 0", 12, MINT, True)
        self.players.pack(anchor="w", pady=(14, 3))
        self.names = self.label(detail, "Запустите сервер для подключения", 11, ICE)
        self.names.pack(anchor="w")
        self.label(panel, "Журнал", 12, ICE, True).pack(anchor="w", pady=(15, 5))
        self.log = tk.Text(panel, height=5, width=56, wrap="word", state="disabled", font=(FONT, 11),
                           bg="#0a2057", fg=ICE, relief="flat", padx=12, pady=9, highlightthickness=0)
        self.log.pack(fill="both", expand=True)
        root.update_idletasks()
        root.minsize(root.winfo_reqwidth(), root.winfo_reqheight())
        self.poll()

    def label(self, parent, text, size, color, bold=False):
        return tk.Label(parent, text=text, fg=color, bg=parent["bg"], justify="left",
                        wraplength=355, font=(FONT, size, "bold" if bold else "normal"))

    def button(self, parent, text, action, primary=False, side="left"):
        bg, fg = (GOLD, NIGHT) if primary else ("#3158ad", "white")
        button = tk.Button(parent, text=text, command=action, bg=bg, fg=fg,
                           activebackground="#ffe994" if primary else "#4975d5", activeforeground=fg,
                           disabledforeground="#98b0dc", font=(FONT, 11, "bold"), cursor="hand2",
                           relief="flat", borderwidth=0, highlightthickness=0, padx=12, pady=8)
        if os.name != "nt":
            button.config(highlightbackground=parent["bg"])
        button.pack(side=side, anchor="w", padx=(0, 7))
        return button

    def draw_header(self, event):
        canvas, width = event.widget, event.width
        canvas.delete("all")
        colors = (GOLD, "#ff6268", MINT, "#7bcaff")
        bulbs = [(x, 9 + 12 * (1 - (2*x/width - 1)**2)) for x in range(10, width, 34)]
        canvas.create_line(bulbs, fill="#4667a3", smooth=True)
        for x, y in bulbs:
            canvas.create_oval(x-4, y, x+4, y+10, fill=colors[x//34 % 4], width=0)
        if self.logo:
            canvas.create_image(22, 74, image=self.logo, anchor="w")
        else:
            canvas.create_text(24, 74, text="Ёлки-квиз", fill="white", font=(FONT, 26, "bold"), anchor="w")
        self.status = canvas.create_text(width-24, 74, anchor="e", font=(FONT, 15, "bold"))
        self.header = canvas
        self.show_status()

    def show_status(self):
        text = "Сервер работает" if self.host else "Запуск…" if self.process else "Сервер остановлен"
        self.header.itemconfigure(self.status, text="●  " + text, fill=MINT if self.host else ICE)

    def clear_qr(self):
        self.qr.delete("all")
        self.qr.configure(bg="#0c245d")
        self.qr.create_text(QR_SIZE/2, QR_SIZE/2-26, text="❄", fill=ICE, font=(FONT, 40))
        self.qr.create_text(QR_SIZE/2, QR_SIZE/2+34, text="QR-код появится\nпосле запуска", fill=ICE,
                            font=(FONT, 12), justify="center")

    def copy_link(self):
        self.root.clipboard_clear()
        self.root.clipboard_append(self.link)
        self.write("Ссылка для игроков скопирована.")

    def write(self, message):
        self.log.configure(state="normal")
        self.log.insert("end", strftime("%H:%M:%S  ") + message + "\n")
        if int(self.log.index("end-1c").split(".")[0]) > 200:
            self.log.delete("1.0", "2.0")
        self.log.see("end")
        self.log.configure(state="disabled")

    def start(self):
        node = os.environ.get("QUIZ_NODE") or shutil.which("node")
        if not node:
            self.write("Установите Node.js LTS с nodejs.org и снова откройте сервер.")
            return
        env = os.environ.copy()
        if self.ip.get() == "Авто":
            env.pop("QUIZ_IP", None)
        else:
            env["QUIZ_IP"] = self.ip.get()
        try:
            self.process = subprocess.Popen(
                [node, "server.cjs", "--folder", "--gui"], cwd=ROOT, env=env, stdin=subprocess.PIPE,
                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8",
                errors="replace", creationflags=CREATE_FLAGS)
        except OSError as error:
            self.write(str(error))
            return
        self.show_status()
        self.start_button.configure(state="disabled")
        self.stop_button.configure(state="normal")
        self.ip.configure(state="disabled")
        Thread(target=self.read_events, args=(self.process,), daemon=True).start()

    def read_events(self, process):
        for line in process.stdout:
            try:
                event = json.loads(line)
            except ValueError:
                event = {"type": "log", "message": line.strip()}
            self.events.put(event)
        process.wait()
        self.events.put({"type": "stopped"})

    def poll(self):
        while True:
            try:
                event = self.events.get_nowait()
            except Empty:
                break
            kind = event["type"]
            if kind == "ready":
                self.host = event["host"]
                self.show_status()
                self.ip.configure(values=["Авто", *event["addresses"]])
                self.open_button.configure(state="normal")
                self.link = event["link"]
                self.address.configure(text=self.link)
                self.copy_button.configure(state="normal")
                self.draw_qr(event["qr"])
                self.write("Откройте игру, задайте имена и включите игровые кнопки в настройках.")
            elif kind == "status":
                names = event["players"]
                note = ", ".join(names) if names else "Ждём игроков" if event["live"] else "Включите кнопки в игре"
                self.players.configure(text=f"Телефоны · {len(names)}")
                if self.names["text"] != note:
                    self.names.configure(text=note)
            elif kind == "stopped":
                self.process = self.host = None
                self.show_status()
                self.start_button.configure(state="normal")
                self.stop_button.configure(state="disabled")
                self.open_button.configure(state="disabled")
                self.ip.configure(state="readonly")
                self.players.configure(text="Телефоны · 0")
                self.names.configure(text="Запустите сервер для подключения")
                self.address.configure(text=OFFLINE)
                self.copy_button.configure(state="disabled")
                self.clear_qr()
                self.write("Сервер остановлен.")
            elif kind in ("log", "error"):
                self.write(event["message"])
        self.root.after(150, self.poll)

    def draw_qr(self, matrix):
        self.qr.delete("all")
        self.qr.config(bg="white")
        size = QR_SIZE // (len(matrix) + 8)
        offset = (QR_SIZE - len(matrix) * size) // 2
        for y, row in enumerate(matrix):
            for x, dark in enumerate(row):
                if dark:
                    left, top = offset + x * size, offset + y * size
                    self.qr.create_rectangle(left, top, left + size, top + size, fill=NIGHT, width=0)

    def open_game(self):
        if self.host and not webbrowser.open(self.host):
            self.write("Введите адрес ведущего в браузере.")

    def stop(self):
        if self.process and not self.process.stdin.closed:
            self.stop_button.configure(state="disabled")
            self.process.stdin.close()

    def close(self):
        self.stop()
        if self.process:
            try:
                self.process.wait(timeout=2)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait()
        self.root.destroy()


if __name__ == "__main__":
    window = tk.Tk()
    ServerWindow(window)
    window.mainloop()

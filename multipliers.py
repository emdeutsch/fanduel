import sys
import json
from PyQt5.QtWidgets import QApplication, QMainWindow, QVBoxLayout, QHBoxLayout, QWidget, QLabel, QLineEdit, QPushButton, QScrollArea, QFormLayout, QMessageBox

class MultiplierApp(QMainWindow):
    def __init__(self, single):
        super().__init__()

        self.setWindowTitle("Set Multipliers")
        self.setGeometry(100, 100, 2000, 1000)  # Setting a large window size
        
        self.filenames = ["qb.json", "rb.json", "wr.json", "te.json", "dst.json", "flex.json", "k.json", "all.json"]
        self.entries = []

        # Central widget
        central_widget = QWidget(self)
        self.setCentralWidget(central_widget)

        # Vertical layout for main content
        main_layout = QVBoxLayout(central_widget)

        # Scroll Area setup
        scroll_area = QScrollArea()
        scroll_area.setWidgetResizable(True)
        main_layout.addWidget(scroll_area)

        # Scroll Area Content
        scroll_content = QWidget()
        scroll_area.setWidget(scroll_content)
        scroll_layout = QHBoxLayout(scroll_content)

        if single:
            self.display_players("all.json", scroll_layout)
        else:
            for filename in self.filenames:
                if filename != "flex.json" and filename != "k.json" and filename != "all.json":
                    self.display_players(filename, scroll_layout)

        # Submit and Reset buttons
        button_layout = QHBoxLayout()
        main_layout.addLayout(button_layout)

        submit_button = QPushButton("Submit")
        submit_button.clicked.connect(self.submit)
        button_layout.addWidget(submit_button)

        reset_button = QPushButton("Reset")
        reset_button.clicked.connect(self.reset_multipliers)
        button_layout.addWidget(reset_button)

    def display_players(self, filename, layout):
        form_layout = QFormLayout()
        player_column = QWidget()
        player_column.setLayout(form_layout)
        layout.addWidget(player_column)

        try:
            with open(filename, 'r') as file:
                players = json.load(file)

                for player in players:
                    player_info = f"{player['name']} - Projection: {player.get('projection', 'N/A')} - Salary: {player.get('salary', 'N/A')}"
                    label = QLabel(player_info)
                    entry = QLineEdit()
                    entry.setText(str(player.get('multiplier', "1")))
                    entry.setFixedWidth(50)  # Adjust the width as needed
                    form_layout.addRow(label, entry)
                    self.entries.append((player, entry))
        except FileNotFoundError:
            QMessageBox.critical(self, "Error", f"File {filename} not found.")
        except json.JSONDecodeError:
            QMessageBox.critical(self, "Error", f"Error decoding JSON from {filename}.")
        except Exception as e:
            QMessageBox.critical(self, "Error", f"Unexpected error: {e}")


    def reset_multipliers(self):
        for _, entry in self.entries:
            entry.setText("1")

    def submit(self):
        for player, entry in self.entries:
            try:
                multiplier = float(entry.text())
            except ValueError:
                QMessageBox.critical(self, "Error", f"Invalid multiplier for {player['name']}.")
                return

            player['multiplier'] = multiplier

        for filename in self.filenames:
            with open(filename, 'r') as file:
                players = json.load(file)

            for player in players:
                for p, _ in self.entries:
                    if p['name'] == player['name']:
                        player['multiplier'] = p['multiplier']
                        break

            with open(filename, 'w') as file:
                json.dump(players, file)

        QMessageBox.information(self, "Success", "Multipliers updated successfully!")
        self.close()

if __name__ == '__main__':
    app = QApplication(sys.argv)
    ex = MultiplierApp(single=False)  # Set single=True to load all.json only
    ex.show()
    sys.exit(app.exec_())

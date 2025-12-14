# A Dynamic Programming based Python
# Program for 0-1 Knapsack problem
# Returns the maximum value that can
# be put in a knapsack of capacity W
import pandas as pd
import random

def knapSack(W, players, n):
    # Initialize a 2D list to keep track of maximum value, the list of players, and the count of positions
    K = [[{'Value': 0, 'Players': []}
          for _ in range(W + 1)] for _ in range(n + 1)]

    i = 1
    for position_type in players:
        for _ in range(position_type[1]):
            last_position_index = i
            for player in position_type[0]:
                for w in range(W + 1):
                    if w == 0:
                        K[i][w] = {'Value': 0, 'Players': []}
                    elif player["Salary"] <= w:
                        without_this_player = K[i - 1][w]
                        included = False
                        for prev_player in K[last_position_index - 1][w - int(player["Salary"])]["Players"]:
                            if player["Name"] == prev_player["Name"]:
                                included = True
                        if included:
                            K[i][w] = K[i - 1][w]
                        else:
                            with_this_player = {
                                'Value': player["Projection"] * player["Multiplier"] * player["r_factor"] + K[last_position_index - 1][w - int(player["Salary"])]["Value"],
                                'Players': K[last_position_index - 1][w - int(player["Salary"])]["Players"] + [player],
                            }

                            if with_this_player['Value'] > without_this_player['Value']:
                                K[i][w] = with_this_player
                            else:
                                K[i][w] = without_this_player
                    else:
                        K[i][w] = K[i - 1][w]
                i += 1

    return K[n][W]

# Driver program to test above function


# Define the positions and corresponding filenames
positions = {
    "QB": "qb.json",
    "RB": "rb.json",
    "WR": "wr.json",
    "TE": "te.json",
    "FLEX": "flex.json",
    "DST": "dst.json",
}
# positions = {
#     "ALL": "all.json",
# }

# Initialize the players list
players = [[[], 1], [[], 2], [[], 3], [[], 1], [[], 1], [[], 1]]
# players = [[[], 5]]

i = 0
n = 0

r = 15
r_def = 25
# Iterate over each position and corresponding filename
for position, filename in positions.items():
    # Read the JSON file into a DataFrame
    df = pd.read_json(filename)

    # Iterate over each row in the DataFrame and append a dictionary to the players list
    for index, row in df.iterrows():
        player_dict = {
            "Name": row['name'],
            "Position": position,
            "Salary": row['salary'],
            "Projection": row['projection'],
            "Multiplier": row['multiplier'],
            "r_factor": random.uniform(1 - r/100, 1 + r/100) if position != 'DST' else random.uniform(1 - r_def/100, 1 + r_def/100)
        }
        players[i][0].append(player_dict)
        n += players[i][1]
    i += 1

for position_type in players:
    for player in position_type[0]:
        # Adjust the "Salary" of the player
        player["Salary"] = (player["Salary"] - 3000) / 100
        # player["Salary"] = (player["Salary"] - 5000) / 100

# Now, players list will have the updated salary for each player
W = 330
# W = 350

result = knapSack(W, players, n)

print("Maximum Projection: ", result['Value'])
print("Lineup: ")
total_salary = 0
for player in result['Players']:
    print(player)
    # Recalculate the original Salary for the total salary calculation
    total_salary += (player["Salary"] * 100) + 3000
    # total_salary += (player["Salary"] * 100) + 5000

print("Total Salary Used: $", total_salary)

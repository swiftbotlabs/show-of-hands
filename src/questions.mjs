// One question a day. `id` is what goes on chain; never reuse or reword an id after someone has answered it.
// `day` counts from the launch day (0 = launch). Questions stay open after their day.
export const QUESTIONS = [
  { id: 1, day: 0, text: 'What should the next mainnet campaign count besides bridging?', options: ['Using an app', 'Minting an NFT', 'Sending POT to someone', 'Voting on proposals'], source: 'https://portaldot.discourse.group/t/topic/685' },
  { id: 2, day: 1, text: 'Which wallet do you use most on Portaldot?', options: ['Portaldot Wallet on a phone', 'Portaldot Wallet in a browser', 'MetaMask', 'Another one'] },
  { id: 3, day: 2, text: 'What was hardest the first time you bridged?', options: ['Getting WPOT', 'Knowing it had arrived', 'The fees', 'Nothing, it was easy'] },
  { id: 4, day: 3, text: 'How long did your last bridge trip feel?', options: ['Quick', 'All right', 'Too long', 'I have not bridged yet'] },
  { id: 5, day: 4, text: 'What would bring you back to a mainnet app every day?', options: ['A game', 'Something useful', 'People I know there', 'Nothing yet'] },
  { id: 6, day: 5, text: 'What does Portaldot need most right now?', options: ['More apps', 'Clearer guides', 'Faster bridging', 'More people'] },
  { id: 7, day: 6, text: 'When do you usually use Portaldot?', options: ['Morning', 'Afternoon', 'Evening', 'Late at night'] },
  { id: 8, day: 7, text: 'Which mainnet app have you tried besides the bridge?', options: ['A game', 'A tool', 'More than one', 'None yet'] },
  { id: 9, day: 8, text: 'How did you first hear about Portaldot?', options: ['X', 'Telegram or Discord', 'A friend', 'A campaign'] },
  { id: 10, day: 9, text: 'Would you pay a small POT fee for an app you use every day?', options: ['Yes', 'Only a very small one', 'Depends on the app', 'No'] },
  { id: 11, day: 10, text: 'What would make bridging easier?', options: ['Fewer steps', 'A clearer status', 'Lower fees', 'Getting POT without BSC'] },
  { id: 12, day: 11, text: 'How often do you read the Portaldot forum?', options: ['Every day', 'Every week', 'Now and then', 'Never'] },
  { id: 13, day: 12, text: 'Which language would you like Portaldot guides in?', options: ['English', 'Chinese', 'Spanish', 'Another one'] },
  { id: 14, day: 13, text: 'What would you build on Portaldot?', options: ['A game', 'A tool', 'Something with payments', 'I do not build'] },
  { id: 15, day: 14, text: 'Where do you use crypto most?', options: ['Phone', 'Computer', 'Both the same'] },
  { id: 16, day: 15, text: 'How often do you check a transaction on the explorer?', options: ['Every time', 'Sometimes', 'Rarely', 'Never'] },
  { id: 17, day: 16, text: 'What matters most in a wallet app?', options: ['Safety', 'Speed', 'Low fees', 'Ease of use'] },
  { id: 18, day: 17, text: 'Where would you like a weekly summary of these answers?', options: ['Forum', 'Telegram', 'X', 'Nowhere'] },
  { id: 19, day: 18, text: 'Where are you?', options: ['The Americas', 'Europe or Africa', 'Asia', 'Oceania'] },
  { id: 20, day: 19, text: 'After these twenty days, should Show of Hands keep going?', options: ['Yes, every day', 'Yes, once a week', 'Only with questions from the team', 'No'] },
];

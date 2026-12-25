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
];

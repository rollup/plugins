import batman from 'data:application/json, { "batman": "true" }' with { type: 'json' };

expect(batman.batman).toBeTruthy();
expect(batman).toMatchSnapshot();

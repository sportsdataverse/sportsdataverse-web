# Scale checkout rehearsal

Use an isolated API, test database and Stripe test account. Leave production billing disabled.

1. Check that the API includes sdv-db #490. The web checkout sends the current terms version. The API must record that version and the agreement time on the session and the subscription.
2. Set SDV_API_SCALE_TEST=1 on the test API with a test key, a distinct STRIPE_PRICE_SCALE_TEST for USD 30 monthly and the test webhook secret. Confirm the test portal offers Developer, Scale and Live in that order. Restart the API.
3. Set SDV_SCALE_TEST=1 only on a preview pointing at that API. Exercise the signup and pricing switches both off and on. Confirm the Scale offer requires both the flag and the sandbox catalog.
4. Register and prove a test customer. Verify that the terms checkbox starts clear, then check out with the test payment method. Verify the agreement metadata, replay the signed webhook and check one permitted workspace read and its usage entry.
5. Use the portal to move from Developer to Scale to Live and back. Verify historical GraphQL begins at Scale. Live snapshots, feeds and subscriptions must stop on a downgrade. Check a declined upgrade preserves the paid plan. Check end-of-period cancellation and the final return to free access.
6. Cancel sandbox subscriptions before disabling the flags and restarting. Verify Scale disappears, direct checkout is rejected and no production IDs or credentials were used.

Local regression tests use simulated Stripe responses. A successful run does not verify an actual Stripe account, portal configuration or webhook delivery.

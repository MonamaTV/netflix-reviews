// Run with `npm run test:rules`, which starts the Firestore emulator around this file.
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  setLogLevel,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';

const TITLE = 'titles/111';
const COMMENT = `${TITLE}/comments/c1`;

let env;
let ann;
let bob;
let nameless; // Has an account but never chose a username.
let visitor; // Has no account at all.

before(async () => {
  setLogLevel('silent'); // Denied writes are expected here and would flood the output.
  env = await initializeTestEnvironment({
    projectId: 'demo-second-screen',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  ann = env.authenticatedContext('ann').firestore();
  bob = env.authenticatedContext('bob').firestore();
  nameless = env.authenticatedContext('nameless').firestore();
  visitor = env.unauthenticatedContext().firestore();
});

after(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (db) => {
    for (const name of ['Ann', 'Bob']) {
      const uid = name.toLowerCase();
      await setDoc(doc(db, 'users', uid), { username: name, usernameLower: uid, createdAt: ago(60) });
      await setDoc(doc(db, 'usernames', uid), { uid, createdAt: ago(60) });
    }
  });
});

// ---- Helpers: each builds the write the extension will make, with overrides to break it ----

const ago = (seconds) => Timestamp.fromMillis(Date.now() - seconds * 1000);
const now = serverTimestamp;
const seed = (write) => env.withSecurityRulesDisabled((context) => write(context.firestore()));

function commit(db, build) {
  const batch = writeBatch(db);
  build(
    {
      set: (path, data) => batch.set(doc(db, path), data),
      update: (path, data) => batch.update(doc(db, path), data),
      delete: (path) => batch.delete(doc(db, path)),
    },
    db,
  );
  return batch.commit();
}

const newTitle = (data) => ({
  displayTitle: 'Some Show',
  likes: 0,
  dislikes: 0,
  commentCount: 0,
  lastCommentId: '',
  updatedAt: now(),
  ...data,
});
const newComment = (uid, username, data) => ({
  uid,
  username,
  text: 'Great episode',
  likes: 0,
  dislikes: 0,
  score: 0,
  createdAt: now(),
  ...data,
});

/** The first comment on a title, by Ann. */
function postFirst(db, { comment, title, stamp = { lastCommentAt: now() }, uid = 'ann' } = {}) {
  return commit(db, (w) => {
    w.set(COMMENT, newComment(uid, 'Ann', comment));
    w.set(TITLE, newTitle({ commentCount: 1, lastCommentId: 'c1', ...title }));
    if (stamp) w.update(`users/${uid}`, stamp);
  });
}

/** Another comment on a title that already exists. */
function postNext(db, uid, username, id) {
  return commit(db, (w) => {
    w.set(`${TITLE}/comments/${id}`, newComment(uid, username));
    w.update(TITLE, { commentCount: increment(1), lastCommentId: id, updatedAt: now() });
    w.update(`users/${uid}`, { lastCommentAt: now() });
  });
}

/** Sets (1 / -1) or removes (0) a vote, changing the counters by the given amounts. */
function vote(db, uid, value, likes, dislikes, score = likes - dislikes) {
  return commit(db, (w) => {
    const path = `${COMMENT}/votes/${uid}`;
    if (value) w.set(path, { value, updatedAt: now() });
    else w.delete(path);
    w.update(COMMENT, {
      likes: increment(likes),
      dislikes: increment(dislikes),
      score: increment(score),
    });
  });
}

/** Like `vote`, but on an existing title. */
function voteTitle(db, uid, value, likes, dislikes, extra) {
  return commit(db, (w) => {
    const path = `${TITLE}/votes/${uid}`;
    if (value) w.set(path, { value, updatedAt: now() });
    else w.delete(path);
    w.update(TITLE, {
      likes: increment(likes),
      dislikes: increment(dislikes),
      updatedAt: now(),
      ...extra,
    });
  });
}

/** The first vote on a title. */
function voteFirst(db, uid, value, title) {
  return commit(db, (w) => {
    w.set(`${TITLE}/votes/${uid}`, { value, updatedAt: now() });
    w.set(TITLE, newTitle(title));
  });
}

function removeComment(db, count = -1) {
  return commit(db, (w) => {
    w.delete(COMMENT);
    w.update(TITLE, { commentCount: increment(count), lastCommentId: 'c1', updatedAt: now() });
  });
}

function claim(db, uid, username, name = username.toLowerCase(), extra = {}) {
  return commit(db, (w) => {
    w.set(`usernames/${name}`, { uid, createdAt: now() });
    w.set(`users/${uid}`, { username, usernameLower: name, createdAt: now(), ...extra });
  });
}

// ---- Tests ----

describe('usernames', () => {
  test('can be claimed by someone without one', () =>
    assertSucceeds(claim(nameless, 'nameless', 'Carl_1')));

  test('cannot be stolen, whatever the capitalisation', async () => {
    await assertFails(claim(nameless, 'nameless', 'Ann'));
    await assertFails(claim(nameless, 'nameless', 'ANN'));
    await assertFails(
      setDoc(doc(nameless, 'users/nameless'), {
        username: 'Ann',
        usernameLower: 'ann',
        createdAt: now(),
      }),
    );
    await assertFails(deleteDoc(doc(bob, 'usernames/ann')));
  });

  test('must be valid and stored without extra data', async () => {
    await assertFails(claim(visitor, 'visitor', 'Carl'));
    await assertFails(claim(nameless, 'nameless', 'ab'));
    await assertFails(claim(nameless, 'nameless', 'a'.repeat(21)));
    await assertFails(claim(nameless, 'nameless', 'bad-name'));
    await assertFails(claim(nameless, 'nameless', 'Carl', 'other'));
    await assertFails(claim(nameless, 'nameless', 'Carl', 'carl', { email: 'a@b.c' }));
  });

  test('can be changed, but only by releasing the old one', async () => {
    const rename = (release) =>
      commit(ann, (w) => {
        w.set('usernames/annie', { uid: 'ann', createdAt: now() });
        w.update('users/ann', { username: 'Annie', usernameLower: 'annie' });
        if (release) w.delete('usernames/ann');
      });
    await assertFails(setDoc(doc(ann, 'usernames/spare'), { uid: 'ann', createdAt: now() }));
    await assertFails(deleteDoc(doc(ann, 'usernames/ann')));
    await assertFails(rename(false));
    await assertSucceeds(rename(true));
    await assertSucceeds(claim(nameless, 'nameless', 'Ann'));
  });

  test("profiles are private, and nobody can write to someone else's", async () => {
    await assertSucceeds(getDoc(doc(ann, 'users/ann')));
    await assertFails(getDoc(doc(bob, 'users/ann')));
    await assertFails(updateDoc(doc(bob, 'users/ann'), { lastCommentAt: now() }));
  });
});

describe('comments', () => {
  test('can be posted with a username', () => assertSucceeds(postFirst(ann)));

  test('cannot be posted without an account or username', async () => {
    await assertFails(postFirst(visitor, { stamp: null }));
    await assertFails(postFirst(nameless, { uid: 'nameless', stamp: null }));
  });

  test('cannot impersonate anyone', async () => {
    await assertFails(postFirst(ann, { comment: { uid: 'bob' } }));
    await assertFails(postFirst(ann, { comment: { username: 'Bob' } }));
  });

  test('must have 1-500 characters of text', async () => {
    await assertFails(postFirst(ann, { comment: { text: '' } }));
    await assertFails(postFirst(ann, { comment: { text: '   ' } }));
    await assertFails(postFirst(ann, { comment: { text: 42 } }));
    await assertFails(postFirst(ann, { comment: { text: 'x'.repeat(501) } }));
    await assertSucceeds(postFirst(ann, { comment: { text: 'x'.repeat(500) } }));
  });

  test('must start at zero, at the current time, without extra data', async () => {
    await assertFails(postFirst(ann, { comment: { likes: 5, score: 5 } }));
    await assertFails(postFirst(ann, { comment: { score: 1 } }));
    await assertFails(postFirst(ann, { comment: { createdAt: ago(60) } }));
    await assertFails(postFirst(ann, { comment: { photo: 'x' } }));
  });

  test('must be counted exactly once', async () => {
    await assertFails(postFirst(ann, { title: { commentCount: 0 } }));
    await assertFails(postFirst(ann, { title: { commentCount: 2 } }));
    await assertFails(postFirst(ann, { title: { lastCommentId: 'other' } }));
    await assertFails(setDoc(doc(ann, COMMENT), newComment('ann', 'Ann')));
    await postFirst(ann);
    await assertFails(
      commit(bob, (w) => {
        w.set(`${TITLE}/comments/c2`, newComment('bob', 'Bob'));
        w.update('users/bob', { lastCommentAt: now() }); // Everything but the title.
      }),
    );
  });

  test('are limited to one every 15 seconds', async () => {
    await assertFails(postFirst(ann, { stamp: null }));
    await assertFails(postFirst(ann, { stamp: { lastCommentAt: ago(60) } }));
    await assertSucceeds(postFirst(ann));
    await assertFails(postNext(ann, 'ann', 'Ann', 'c2'));
    await assertFails(updateDoc(doc(ann, 'users/ann'), { lastCommentAt: deleteField() }));
    await assertSucceeds(postNext(bob, 'bob', 'Bob', 'c2'));
    await seed((db) => updateDoc(doc(db, 'users/ann'), { lastCommentAt: ago(16) }));
    await assertSucceeds(postNext(ann, 'ann', 'Ann', 'c3'));
  });

  test('cannot get around the limit by posting several at once', () =>
    assertFails(
      commit(ann, (w) => {
        w.set(COMMENT, newComment('ann', 'Ann'));
        w.set(`${TITLE}/comments/c2`, newComment('ann', 'Ann'));
        w.set(TITLE, newTitle({ commentCount: 2, lastCommentId: 'c1' }));
        w.update('users/ann', { lastCommentAt: now() });
      }),
    ));

  test('cannot be edited', async () => {
    await postFirst(ann);
    await assertFails(updateDoc(doc(ann, COMMENT), { text: 'Edited' }));
    await assertFails(updateDoc(doc(ann, COMMENT), { username: 'Bob' }));
  });

  test('can be deleted only by the author, and only with the count', async () => {
    await postFirst(ann);
    await assertFails(removeComment(bob));
    await assertFails(deleteDoc(doc(ann, COMMENT)));
    await assertFails(removeComment(ann, 0));
    await assertFails(removeComment(ann, -2));
    await assertSucceeds(removeComment(ann));
  });

  test('can be read by anyone, sorted by top or new', async () => {
    await postFirst(ann);
    const comments = collection(visitor, `${TITLE}/comments`);
    await assertSucceeds(getDoc(doc(visitor, TITLE)));
    await assertSucceeds(getDocs(query(comments, orderBy('createdAt', 'desc'), limit(20))));
    await assertSucceeds(
      getDocs(query(comments, orderBy('score', 'desc'), orderBy('createdAt', 'desc'), limit(20))),
    );
  });
});

describe('votes', () => {
  beforeEach(() => postFirst(ann));

  test('can be added, switched and removed', async () => {
    await assertSucceeds(vote(bob, 'bob', 1, 1, 0));
    await assertSucceeds(vote(bob, 'bob', -1, -1, 1));
    await assertSucceeds(vote(bob, 'bob', 0, 0, -1));
    await assertSucceeds(vote(bob, 'bob', -1, 0, 1));
  });

  test('cannot be counted twice', async () => {
    await vote(bob, 'bob', 1, 1, 0);
    await assertFails(vote(bob, 'bob', 1, 1, 0));
    await assertFails(vote(bob, 'bob', -1, 0, 1)); // Keeps the old like as well.
  });

  test('must change the counters by the exact amount', async () => {
    await assertFails(vote(bob, 'bob', 1, 2, 0));
    await assertFails(vote(bob, 'bob', 1, 0, 1));
    await assertFails(vote(bob, 'bob', 1, 1, 0, 5));
    await assertFails(setDoc(doc(bob, `${COMMENT}/votes/bob`), { value: 1, updatedAt: now() }));
    await vote(bob, 'bob', 1, 1, 0);
    await assertFails(deleteDoc(doc(bob, `${COMMENT}/votes/bob`)));
  });

  test('counters cannot be faked without a vote, even by the author', async () => {
    const fake = { likes: increment(1), score: increment(1) };
    await assertFails(updateDoc(doc(bob, COMMENT), fake));
    await assertFails(updateDoc(doc(ann, COMMENT), fake));
    await assertFails(updateDoc(doc(ann, COMMENT), { score: 99 }));
  });

  test('need a username, a valid value and your own vote', async () => {
    await assertFails(vote(visitor, 'visitor', 1, 1, 0));
    await assertFails(vote(nameless, 'nameless', 1, 1, 0));
    await assertFails(vote(bob, 'ann', 1, 1, 0));
    await assertFails(vote(bob, 'bob', 5, 5, 0));
    await assertFails(vote(bob, 'bob', 5, 0, 0));
  });

  test("are private: you can read yours, not someone else's", async () => {
    await vote(bob, 'bob', 1, 1, 0);
    await assertSucceeds(getDoc(doc(bob, `${COMMENT}/votes/bob`)));
    await assertFails(getDoc(doc(ann, `${COMMENT}/votes/bob`)));
    await assertFails(getDocs(collection(bob, `${COMMENT}/votes`)));
  });
});

describe('title votes', () => {
  test('can be added, switched and removed', async () => {
    await assertSucceeds(voteFirst(ann, 'ann', 1, { likes: 1 }));
    await assertSucceeds(voteTitle(bob, 'bob', -1, 0, 1));
    await assertSucceeds(voteTitle(ann, 'ann', -1, -1, 1));
    await assertSucceeds(voteTitle(ann, 'ann', 0, 0, -1));
    await assertSucceeds(voteTitle(ann, 'ann', 1, 1, 0));
  });

  test('cannot be counted twice', async () => {
    await voteFirst(ann, 'ann', 1, { likes: 1 });
    await assertFails(voteTitle(ann, 'ann', 1, 1, 0));
    await assertFails(voteTitle(ann, 'ann', -1, 0, 1)); // Keeps the old like as well.
  });

  test('must change the counters by the exact amount', async () => {
    await assertFails(voteFirst(ann, 'ann', 1, { likes: 2 }));
    await assertFails(voteFirst(ann, 'ann', 1, { dislikes: 1 }));
    await assertFails(voteFirst(ann, 'ann', 1));
    await voteFirst(ann, 'ann', 1, { likes: 1 });
    await assertFails(voteTitle(bob, 'bob', 1, 5, 0));
    await assertFails(voteTitle(bob, 'bob', 1, 1, 1));
    await assertFails(setDoc(doc(bob, `${TITLE}/votes/bob`), { value: 1, updatedAt: now() }));
    await assertFails(deleteDoc(doc(ann, `${TITLE}/votes/ann`)));
  });

  test('counters cannot be faked without a vote, even next to a real comment', async () => {
    await assertFails(setDoc(doc(ann, TITLE), newTitle({ likes: 1 })));
    await assertFails(postFirst(ann, { title: { dislikes: 10 } }));
    await postFirst(ann);
    await assertFails(updateDoc(doc(bob, TITLE), { likes: increment(1), updatedAt: now() }));
    await assertFails(updateDoc(doc(bob, TITLE), { dislikes: 50, updatedAt: now() }));
  });

  test('need a username, a valid value and your own vote', async () => {
    await assertFails(voteFirst(visitor, 'visitor', 1, { likes: 1 }));
    await assertFails(voteFirst(nameless, 'nameless', 1, { likes: 1 }));
    await assertFails(voteFirst(ann, 'bob', 1, { likes: 1 }));
    await assertFails(voteFirst(ann, 'ann', 5, { likes: 5 }));
  });

  test("are private: you can read yours, not someone else's", async () => {
    await voteFirst(ann, 'ann', 1, { likes: 1 });
    await assertSucceeds(getDoc(doc(ann, `${TITLE}/votes/ann`)));
    await assertFails(getDoc(doc(bob, `${TITLE}/votes/ann`)));
    await assertFails(getDocs(collection(ann, `${TITLE}/votes`)));
  });

  test('mix with comments, also on titles saved by older versions', async () => {
    const { likes, dislikes, ...old } = newTitle({ ratingSum: 0, ratingCount: 0 });
    await seed((db) => setDoc(doc(db, TITLE), old));
    await assertSucceeds(postNext(ann, 'ann', 'Ann', 'c1'));
    await assertSucceeds(voteTitle(bob, 'bob', 1, 1, 0));
    await assertSucceeds(voteTitle(bob, 'bob', -1, -1, 1));
    await assertSucceeds(postNext(bob, 'bob', 'Bob', 'c2'));
    await assertSucceeds(removeComment(ann));
  });
});

describe('titles', () => {
  test('cannot be created, faked or deleted on their own', async () => {
    await assertFails(setDoc(doc(ann, TITLE), newTitle()));
    await voteFirst(ann, 'ann', 1, { likes: 1 });
    const fake = (data) => updateDoc(doc(bob, TITLE), { updatedAt: now(), ...data });
    await assertFails(fake({ likes: 500 }));
    await assertFails(fake({ commentCount: 100 }));
    await assertFails(fake({ commentCount: 1, lastCommentId: 'missing' }));
    await assertFails(fake({}));
    await assertFails(deleteDoc(doc(ann, TITLE)));
  });

  test('need a numeric id', () =>
    assertFails(
      commit(ann, (w) => {
        w.set('titles/junk/votes/ann', { value: 1, updatedAt: now() });
        w.set('titles/junk', newTitle({ likes: 1 }));
      }),
    ));

  test('keep their label once it is known', async () => {
    await voteFirst(ann, 'ann', 1, { likes: 1, displayTitle: '' });
    await assertSucceeds(voteTitle(bob, 'bob', 1, 1, 0, { displayTitle: 'Some Show' }));
    await assertFails(voteTitle(bob, 'bob', 0, -1, 0, { displayTitle: 'Vandalised' }));
  });

  test('cannot hold extra data', async () => {
    await assertFails(voteFirst(ann, 'ann', 1, { likes: 1, note: 'x' }));
    await voteFirst(ann, 'ann', 1, { likes: 1 });
    await assertFails(voteTitle(bob, 'bob', 1, 1, 0, { note: 'x' }));
  });
});

describe('moderation', () => {
  const REPORT = 'reports/111_c1_bob';
  const report = (db, uid, data, path = `reports/111_c1_${uid}`) =>
    setDoc(doc(db, path), { uid, videoId: '111', commentId: 'c1', createdAt: now(), ...data });

  beforeEach(async () => {
    await seed((db) => setDoc(doc(db, 'moderators/ann'), {}));
    await postNextTo(bob);
  });
  /** A comment by Bob, so that Ann isn't its author. */
  const postNextTo = (db) =>
    commit(db, (w) => {
      w.set(COMMENT, newComment('bob', 'Bob'));
      w.set(TITLE, newTitle({ commentCount: 1, lastCommentId: 'c1' }));
      w.update('users/bob', { lastCommentAt: now() });
    });

  test('a comment can be reported, once per person', async () => {
    await assertSucceeds(report(bob, 'bob'));
    await assertSucceeds(report(bob, 'bob')); // Refreshes the same report.
    await assertFails(report(bob, 'bob', {}, 'reports/another'));
    await assertFails(report(bob, 'bob', {}, `${REPORT}_2`));
  });

  test('reports must be honest, plain and about a real comment', async () => {
    await assertFails(report(visitor, 'visitor'));
    await assertFails(report(nameless, 'nameless'));
    await assertFails(report(bob, 'ann'));
    await assertFails(report(bob, 'bob', { note: 'x' }));
    await assertFails(report(bob, 'bob', { createdAt: ago(60) }));
    await assertFails(report(bob, 'bob', { commentId: 'missing' }, 'reports/111_missing_bob'));
  });

  test('only moderators can see and clear reports', async () => {
    await report(bob, 'bob');
    for (const db of [visitor, nameless, bob]) {
      await assertFails(getDoc(doc(db, REPORT)));
      await assertFails(getDocs(collection(db, 'reports')));
      await assertFails(deleteDoc(doc(db, REPORT)));
    }
    const listed = query(collection(ann, 'reports'), orderBy('createdAt', 'desc'), limit(100));
    await assertSucceeds(getDocs(listed));
    await assertSucceeds(deleteDoc(doc(ann, REPORT)));
  });

  test('a full page of reports can be cleared at once', async () => {
    const ids = Array.from({ length: 100 }, (_, i) => `reports/111_c1_u${i}`);
    await seed((db) => commit(db, (w) => ids.forEach((id) => w.set(id, { createdAt: now() }))));
    await assertSucceeds(commit(ann, (w) => ids.forEach((id) => w.delete(id))));
  });

  test("moderators can delete anyone's comment, but the count must still match", async () => {
    await assertFails(removeComment(ann, 0));
    await assertFails(deleteDoc(doc(ann, COMMENT)));
    await assertSucceeds(removeComment(ann));
  });

  test('moderators cannot edit comments', () =>
    assertFails(updateDoc(doc(ann, COMMENT), { text: 'changed' })));

  test('nobody can make themselves a moderator or see who is one', async () => {
    await assertFails(setDoc(doc(bob, 'moderators/bob'), {}));
    await assertFails(setDoc(doc(ann, 'moderators/bob'), {}));
    await assertFails(deleteDoc(doc(ann, 'moderators/ann')));
    await assertFails(getDoc(doc(bob, 'moderators/ann')));
    await assertFails(getDocs(collection(ann, 'moderators')));
    await assertSucceeds(getDoc(doc(ann, 'moderators/ann')));
  });
});

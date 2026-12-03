import { addCard, deleteCard, moveCard } from '../actions'
import { board, type Card, columns, type Status } from '../board'
import { AddCardForm } from '../components/AddCardForm'
import { Draggable, DropZone } from '../components/DragAndDrop'

export async function BoardPage() {
  const cards = await board.list()
  return (
    <>
      <h1>Kanban</h1>
      <div className="board">
        {columns.map((column, i) => {
          const here = cards.filter((c) => c.status === column.status)
          return (
            <DropZone key={column.status} status={column.status} move={moveCard}>
              <h2>
                {column.title} <span className="count">{here.length}</span>
              </h2>
              <ul>
                {here.map((card) => (
                  <CardItem key={card.id} card={card} left={columns[i - 1]?.status} right={columns[i + 1]?.status} />
                ))}
              </ul>
              <AddCardForm status={column.status} action={addCard} />
            </DropZone>
          )
        })}
      </div>
    </>
  )
}

// A card is a server component; <Draggable> (a client component) only wraps
// it. Its buttons are forms of bound server actions: without JavaScript they
// post the page, with it React calls the action and swaps the new page in.
function CardItem({ card, left, right }: { card: Card; left?: Status; right?: Status }) {
  return (
    <Draggable id={card.id}>
      <p>{card.title}</p>
      <div className="actions">
        {left && (
          <form action={moveCard.bind(null, card.id, left)}>
            <button aria-label={`Move “${card.title}” left`}>←</button>
          </form>
        )}
        <form action={deleteCard.bind(null, card.id)}>
          <button aria-label={`Delete “${card.title}”`}>×</button>
        </form>
        {right && (
          <form action={moveCard.bind(null, card.id, right)}>
            <button aria-label={`Move “${card.title}” right`}>→</button>
          </form>
        )}
      </div>
    </Draggable>
  )
}
